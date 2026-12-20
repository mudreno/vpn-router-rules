# Политика безопасности / Security policy

[English below](#english)

## Сообщить об уязвимости

Не публикуйте уязвимость, секреты или рабочий способ обхода доступа в открытом issue. Для приватного сообщения используйте канал связи, указанный в профиле сопровождающего репозитория на GitHub. Если такой канал не указан или недоступен, сначала создайте issue без деталей эксплуатации и попросите приватный контакт.

В сообщении укажите затронутые версии, компонент, предпосылки, шаги воспроизведения и возможные последствия. Удалите пароли, токены, IP-адреса и другие данные, которые могут идентифицировать сеть или пользователя. Не проводите проверку на чужих системах.

## Область проверки

Проект включает браузерные расширения и скрипты для OpenWrt / nikki (Mihomo). Текущие файлы следует проверять на предмет обработки учётных данных, HTTP(S)-запросов, разрешений браузера и изменений конфигурации роутера.

В 2.4.0 HTTP требует явного разрешения. Оно действует для обоих адресов и не защищает от перехвата. Используйте HTTPS и храните пароль и секрет только до конца сеанса.

## Поддержка

Сроки ответа и исправления не гарантируются. Не отправляйте секреты даже при приватном сообщении; предоставьте минимальный воспроизводимый пример с заменёнными значениями.

## English

### Reporting a vulnerability

Do not disclose a vulnerability, secrets, or a working access bypass in a public issue. For a private report, use the contact channel listed in the repository maintainer's GitHub profile. If no such channel is listed or available, open an issue without exploit details and ask for a private contact.

Include affected versions, component, prerequisites, reproduction steps and potential impact. Remove passwords, tokens, IP addresses and other information that could identify a network or user. Do not test against systems you do not own or have permission to assess.

### Scope

The project includes browser extensions and scripts for OpenWrt / nikki (Mihomo). Review current files for credential handling, HTTP(S) requests, browser permissions and router configuration changes.

In 2.4.0, HTTP requires explicit permission covering both endpoints. Consent does not prevent interception. Use HTTPS and session-only credentials.

### Support

Response and remediation times are not guaranteed. Do not send secrets, even in a private report; provide a minimal reproducible example with substituted values instead.
