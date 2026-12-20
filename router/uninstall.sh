#!/bin/sh
# Удаление серверной части «VPN Router Rules»: правила и списки из nikki, rpcd-плагин,
# пользователь browser-vpn. Файлы списков сохраняются в /etc/nikki/backup-browser-vpn-<время>/.
# nikki.mixin.rule / rule_provider не трогает — их могли включить и для других правил.

B=/etc/nikki/backup-browser-vpn-$(date +%Y%m%d-%H%M%S)
mkdir -p "$B"
cp /etc/config/nikki /etc/config/rpcd "$B/" 2>/dev/null
cp /etc/nikki/run/providers/rule/browser-vpn*.txt "$B/" 2>/dev/null
echo "• бэкап: $B"

for s in browser_vpn browser_vpn_geo browser_vpn_provider browser_vpn_geo_provider; do
	uci -q delete nikki.$s
done
uci commit nikki
uci -q delete rpcd.browser_vpn
uci commit rpcd

rm -f /etc/nikki/run/providers/rule/browser-vpn.txt /etc/nikki/run/providers/rule/browser-vpn-geo.txt
rm -f /usr/share/rpcd/ucode/browser-vpn.uc /usr/share/rpcd/acl.d/browser-vpn.json
rm -rf /usr/libexec/browser-vpn /tmp/browser-vpn

/etc/init.d/rpcd restart
/etc/init.d/nikki reload
echo "Удалено."
