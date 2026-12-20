#!/bin/sh
# Установка серверной части расширения «VPN Router Rules» на OpenWrt с nikki (Mihomo).
#
#   sh install.sh --check        — только проверить роутер и показать, что будет сделано
#   sh install.sh <ГРУППА>       — установить; ГРУППА — прокси-группа Mihomo, через которую
#                                  пойдут добавленные сайты (список групп покажет --check)
#   RESET_PASSWORD=1 sh install.sh <ГРУППА> — заодно выдать пользователю browser-vpn новый пароль
#
# Что делает:
#   - два списка-файла в /etc/nikki/run/providers/rule/ (домены и категории GeoSite),
#     подключённые к nikki как rule-providers, Mihomo перечитывает их на лету;
#   - два правила RULE-SET,…,<ГРУППА> в правилах nikki — перед первым GEOSITE/GEOIP/MATCH-правилом;
#   - rpcd-плагин поиска домена по GeoSite.dat и пользователя rpcd «browser-vpn»,
#     которому разрешено только это: читать/писать два списка и искать по GeoSite.
# Перед изменениями копирует /etc/config/nikki и /etc/config/rpcd в /etc/nikki/backup-browser-vpn-<время>/.

set -e
HERE=$(cd "$(dirname "$0")" && pwd)
PROFILE=/etc/nikki/run/config.yaml
P=/etc/nikki/run/providers/rule
LIST=$P/browser-vpn.txt
GEO=$P/browser-vpn-geo.txt

die() { echo "ОШИБКА: $*" >&2; exit 1; }
say() { echo "• $*"; }

# ---- проверки ----
[ -x /etc/init.d/nikki ] || die "nikki не установлен (нужен пакет nikki / luci-app-nikki)"
[ -f "$PROFILE" ] || die "нет $PROFILE — запустите nikki хотя бы раз"
command -v yq >/dev/null || die "нет yq (ставится вместе с nikki)"
command -v ucode >/dev/null || die "нет ucode"
[ -f /usr/lib/rpcd/file.so ] || die "нет rpcd-mod-file:  apk add rpcd-mod-file   (или opkg install rpcd-mod-file)"
[ -f /usr/lib/rpcd/ucode.so ] || die "нет rpcd-mod-ucode: apk add rpcd-mod-ucode  (или opkg install rpcd-mod-ucode)"
for f in browser-vpn.uc geoindex.uc; do
	[ -f "$HERE/$f" ] || die "рядом со скриптом нет $f — распакуйте папку router целиком"
	ucode -c -o /dev/null "$HERE/$f" || die "$f не компилируется этой версией ucode"
done
[ -f /usr/lib/uhttpd_ubus.so ] || say "внимание: не найден uhttpd-mod-ubus — расширению нужен доступ к https://<роутер>/ubus"
[ -f /etc/nikki/run/GeoSite.dat ] || say "внимание: нет GeoSite.dat — поиск категорий GeoSite работать не будет (домены — будут)"

GROUPS=$(yq -r '.proxy-groups[].name' "$PROFILE")
PROXIES=$(yq -r '.proxies[].name' "$PROFILE" 2>/dev/null || true)

if [ "$1" = "--check" ] || [ -z "$1" ]; then
	echo "Роутер подходит. Прокси-группы Mihomo:"
	echo "$GROUPS" | sed 's/^/    /'
	echo
	echo "Установка:  sh $0 <ГРУППА>   — например: sh $0 $(echo "$GROUPS" | head -1)"
	exit 0
fi

GROUP=$1
printf '%s\n%s\n' "$GROUPS" "$PROXIES" | grep -qxF "$GROUP" || die "в профиле нет группы или прокси «$GROUP» — список: sh $0 --check"

# ---- бэкап ----
B=/etc/nikki/backup-browser-vpn-$(date +%Y%m%d-%H%M%S)
mkdir -p "$B"
cp /etc/config/nikki /etc/config/rpcd "$B/"
[ -f /usr/share/rpcd/acl.d/browser-vpn.json ] && cp /usr/share/rpcd/acl.d/browser-vpn.json "$B/"
say "бэкап: $B"

# ---- списки ----
mkdir -p "$P"
[ -f "$LIST" ] || : > "$LIST"
[ -f "$GEO" ] || : > "$GEO"
chmod 644 "$LIST" "$GEO"

# ---- nikki: rule-providers и правила ----
if [ "$(uci -q get nikki.mixin.rule)" != "1" ]; then
	say "включаю правила из LuCI (nikki.mixin.rule=1) — если там были выключенные правила, они заработают"
	uci set nikki.mixin.rule='1'
fi
uci set nikki.mixin.rule_provider='1'

uci set nikki.browser_vpn_provider=rule_provider
uci set nikki.browser_vpn_provider.enabled='1'
uci set nikki.browser_vpn_provider.name='browser-vpn'
uci set nikki.browser_vpn_provider.type='file'
uci set nikki.browser_vpn_provider.file_path="$LIST"
uci set nikki.browser_vpn_provider.file_format='text'
uci set nikki.browser_vpn_provider.behavior='domain'

uci set nikki.browser_vpn_geo_provider=rule_provider
uci set nikki.browser_vpn_geo_provider.enabled='1'
uci set nikki.browser_vpn_geo_provider.name='browser-vpn-geo'
uci set nikki.browser_vpn_geo_provider.type='file'
uci set nikki.browser_vpn_geo_provider.file_path="$GEO"
uci set nikki.browser_vpn_geo_provider.file_format='text'
uci set nikki.browser_vpn_geo_provider.behavior='classical'

for s in browser_vpn:browser-vpn browser_vpn_geo:browser-vpn-geo; do
	sec=${s%%:*}; name=${s#*:}
	uci set nikki.$sec=rule
	uci set nikki.$sec.enabled='1'
	uci set nikki.$sec.type='RULE-SET'
	uci set nikki.$sec.matcher="$name"
	uci set nikki.$sec.node="$GROUP"
done

# Позиция среди всех секций nikki (с нуля): первое «широкое» правило — GEOSITE/GEOIP/MATCH/RULE-SET
# (кроме наших). Наши правила встают прямо перед ним, чтобы ручные правила по устройствам
# и доменам оставались выше, а общие списки — ниже.
section_index() {
	uci -X show nikki | awk -F'[.=]' -v want="$1" '
		/^nikki\.[^.]*=/ && NF == 3 { i++; type[$2] = $3; idx[$2] = i - 1; if ($2 == want) { print i - 1; exit } }'
}
anchor_index() {
	uci -X show nikki | awk -F'[.=]' '
		/^nikki\.[^.]*=/ && NF == 3 { i++; type[$2] = $3; idx[$2] = i - 1; next }
		$3 == "type" && type[$2] == "rule" && $2 !~ /^browser_vpn/ {
			v = $4; gsub(/\047/, "", v)
			if (v ~ /^(GEOSITE|GEOIP|MATCH|RULE-SET)$/) { print idx[$2]; exit }
		}'
}
A=$(anchor_index)
if [ -n "$A" ]; then
	uci reorder nikki.browser_vpn="$A"
	uci reorder nikki.browser_vpn_geo="$(( $(section_index browser_vpn) + 1 ))"
	say "правила RULE-SET встали перед первым общим правилом (GEOSITE/GEOIP/MATCH)"
else
	say "общих правил в LuCI нет — правила RULE-SET встали в конец ваших правил (выше правил профиля)"
fi
uci commit nikki

# ---- rpcd: плагин поиска, права, пользователь ----
mkdir -p /usr/share/rpcd/ucode /usr/libexec/browser-vpn
cp "$HERE/browser-vpn.uc" /usr/share/rpcd/ucode/browser-vpn.uc
cp "$HERE/geoindex.uc" /usr/libexec/browser-vpn/geoindex.uc
rm -rf /tmp/browser-vpn

cat > /usr/share/rpcd/acl.d/browser-vpn.json <<ACL
{
  "browser-vpn": {
    "description": "VPN Router Rules: edit nikki browser-vpn lists, look up GeoSite categories",
    "read":  { "ubus": { "file": ["read", "stat"], "browser-vpn": ["geosite"] },
               "file": { "$LIST": ["read"], "$GEO": ["read"] } },
    "write": { "ubus": { "file": ["write"] },
               "file": { "$LIST": ["write"], "$GEO": ["write"] } }
  }
}
ACL

md5crypt() {
	if command -v uhttpd >/dev/null; then uhttpd -m "$1"
	elif command -v mkpasswd >/dev/null; then mkpasswd -m md5 "$1"
	elif command -v openssl >/dev/null; then openssl passwd -1 "$1"
	else die "нечем посчитать хеш пароля (нужен uhttpd, mkpasswd или openssl)"
	fi
}
PW=
if ! uci -q get rpcd.browser_vpn >/dev/null || [ "$RESET_PASSWORD" = 1 ]; then
	PW=$(head -c 16 /dev/urandom | hexdump -v -e '/1 "%02x"')
	[ ${#PW} -eq 32 ] || die "не удалось сгенерировать пароль"
	uci set rpcd.browser_vpn=login
	uci set rpcd.browser_vpn.username='browser-vpn'
	uci set rpcd.browser_vpn.password="$(md5crypt "$PW")"
	uci -q delete rpcd.browser_vpn.read || true
	uci -q delete rpcd.browser_vpn.write || true
	uci add_list rpcd.browser_vpn.read='browser-vpn'
	uci add_list rpcd.browser_vpn.write='browser-vpn'
	uci commit rpcd
fi

/etc/init.d/rpcd restart
sleep 2
ubus list browser-vpn >/dev/null 2>&1 || die "rpcd не загрузил плагин browser-vpn — смотрите logread | grep rpcd"
say "перезапускаю nikki (соединения прервутся на пару секунд)"
/etc/init.d/nikki reload
sleep 5
pidof mihomo >/dev/null || die "mihomo не запустился — откатитесь: sh $HERE/uninstall.sh"
grep -q 'RULE-SET,browser-vpn,' "$PROFILE" || die "правила не попали в конфиг Mihomo — проверьте LuCI → Nikki"

# индекс GeoSite строится в фоне ~15–30 с
ubus call browser-vpn geosite '{"domain":"example.com"}' >/dev/null 2>&1 || true

echo
echo "Готово. Сайты из расширения пойдут через группу «$GROUP»."
if [ -n "$PW" ]; then
	echo
	echo "Пользователь для расширения:  browser-vpn"
	echo "Пароль (покажется один раз):  $PW"
else
	echo "Пользователь browser-vpn уже был — пароль не менялся (новый: RESET_PASSWORD=1 sh $0 $GROUP)."
fi
if [ "${SHOW_MIHOMO_SECRET:-0}" = 1 ]; then
SECRET=$(yq -r '.secret // ""' "$PROFILE")
[ -n "$SECRET" ] && echo "Секрет API Mihomo (поле «Секрет» в расширении, необязательно): $SECRET"
fi
exit 0
