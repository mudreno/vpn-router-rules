# Участие в разработке / Contributing

[English below](#english)

## Перед изменениями

- Правьте исходники, а не собранные ZIP из `dist/`.
- Для интерфейсных и сетевых изменений проверьте варианты Chrome и Firefox.
- Не устанавливайте файлы на роутер и не меняйте внешнюю систему без согласия её владельца.
- Не добавляйте реальные пароли, токены, IP-адреса, пользовательские данные или конфиги.

## Проверки

Запустите из корня:

```sh
bash check.sh
```

Скрипт проверяет синтаксис JavaScript и shell, собирает ZIP и проверяет их целостность. Перед отправкой изменений проверьте `git status` и убедитесь, что в diff только ожидаемые файлы. Тесты не подтверждают работоспособность на всех версиях OpenWrt, nikki и браузеров.

## Запрос на изменение

Опишите проблему, предложенное решение, шаги проверки и возможные последствия. Для исправлений безопасности следуйте [SECURITY.md](SECURITY.md), а не раскрывайте детали в публичном обсуждении.

Версию релиза не меняйте без согласования. При подготовке выпуска проверьте оба манифеста и `CHANGELOG.md`; текущий механизм выпуска использует тег версии и CI.

## English

### Before making changes

- Edit source files, not generated ZIPs under `dist/`.
- For UI and network changes, check both Chrome and Firefox variants.
- Do not install files on a router or modify an external system without its owner's consent.
- Do not add real passwords, tokens, IP addresses, user data or configurations.

### Checks

Run from the repository root:

```sh
bash check.sh
```

The script checks JavaScript and shell syntax, builds ZIPs and verifies their integrity. Before submitting, inspect `git status` and confirm the diff contains only intended files. These checks do not establish compatibility with every OpenWrt, nikki or browser version.

### Change proposals

Describe the problem, proposed solution, verification steps and possible impact. For security issues, follow [SECURITY.md](SECURITY.md) instead of disclosing details publicly.

Do not change the release version without coordination. For a release, check both manifests and `CHANGELOG.md`; the current release process uses a version tag and CI.
