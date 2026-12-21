# Конфиденциальность / Privacy

[English below](#english)

## Что видно из исходников

Расширения запрашивают широкие разрешения для доступа к страницам и сбора связанных с ними хостов. Настройки включают адрес роутера, имя пользователя, пароль и, при настройке, адрес и секрет API Mihomo. В текущем коде настройки сохраняются через `storage.local`; README не трактует это как гарантированное шифрование или защиту от доступа локального пользователя.

Расширение обращается к роутеру через ubus и может обращаться к API Mihomo. Маршрутизация, обработка логов и сетевой мониторинг зависят также от настроек браузера, роутера, ОС и установленного ПО. По одним исходникам нельзя подтвердить, что никакие данные нигде не журналируются или не передаются.

В версии 2.5.0 расширение может записывать в комментарии `#` файла списка `browser-vpn.txt` явные связи между записью сайта и связанными хостами. Эти комментарии нужны для управления зависимостями при удалении сайта; они не содержат историю посещений или полный URL страницы. Другие расширения или инструменты, которые перезаписывают файл и не сохраняют комментарии, могут удалить эти связи.

## HTTP и пароль

В 2.4.0 HTTP требует явного разрешения. В этом режиме данные могут перехватить. При первой настройке пароль и секрет сохраняются в `storage.session`. Если включить хранение в профиле, расширение использует `storage.local`. После обновления с 2.3.2 старые значения сохраняются, пока вы не отключите хранение в профиле и не нажмёте «Сохранить». Режим сеанса не исключает копирования данных браузером или ОС.

## Практические меры

- Используйте HTTPS для управления роутером, если оно корректно настроено.
- Не используйте HTTP через недоверенные сети.
- Ограничьте доступ к роутеру, API и устройству с браузером.
- Не публикуйте пароли, токены, журналы и полные конфигурации в issues.
- Перед установкой просмотрите исходники и изменения, которые вносит установщик.

Это описание основано на доступных файлах репозитория, не является аудитом безопасности или гарантией отсутствия сбора и передачи данных. Для вопросов и исправлений используйте [SECURITY.md](SECURITY.md).

## English

### What the source shows

The extensions request broad permissions to access pages and collect related hosts. Settings include the router address, username, password and, if configured, the Mihomo API address and secret. Current code stores settings via `storage.local`; this document does not treat that as guaranteed encryption or protection from local users.

The extension communicates with the router through ubus and may communicate with the Mihomo API. Routing, logging and network monitoring also depend on browser, router, operating system and installed software settings. Source inspection alone cannot confirm that no data is logged or transmitted anywhere.

In version 2.5.0, the extension may write explicit associations between a site entry and related hosts as `#` comments in `browser-vpn.txt`. These comments support dependency handling when removing a site; they do not contain browsing history or the full page URL. Other extensions or tools that rewrite the file without preserving comments may remove these associations.

### HTTP and password handling

In 2.4.0, HTTP requires explicit permission and can expose credentials. New installations use `storage.session` for credentials by default. Persistent storage uses `storage.local`. After upgrading from 2.3.2, uncheck persistent storage and save to remove previously stored values. Session storage cannot rule out copies made by the browser or OS.

### Practical steps

- Use HTTPS to manage the router when it is configured correctly.
- Do not use HTTP over untrusted networks.
- Restrict access to the router, API and device running the browser.
- Do not publish passwords, tokens, logs or full configurations in issues.
- Review the source and installer changes before installation.

This description is based on the repository files available at the time of writing. It is not a security audit or a guarantee that no data is collected or transmitted. For questions or vulnerability reports, see [SECURITY.md](SECURITY.md).
