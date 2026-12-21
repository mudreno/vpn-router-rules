# VPN Router Rules

[Русский](README.md) | **English**

Browser extensions for Chrome and Firefox let you add domains from the open page and related hosts to VPN routing lists on an OpenWrt router running nikki (Mihomo). GeoSite category lookup is available when router geodata is configured.

![VPN Router Rules](docs/cover.svg)

**2.5.0** | [Download](https://github.com/mudreno/vpn-router-rules/releases/tag/v2.5.0) | [GPL-3.0-or-later](NOTICE)

Version 2.5.0 stores associations between a site and the hosts added for it in comments in the router's list. When removing a site, the extension can remove its unique dependencies while keeping shared ones. See the [guide](ИНСТРУКЦИЯ.md). Older entries without associations remain manual-removal candidates. Update every extension/browser profile used to edit the list: writing the list from an older version removes association comments.

HTTPS is the default. HTTP requires explicit permission. New installations keep credentials in session storage by default. Review saved credentials after upgrading.

UI illustrations with fictional data: [popup](docs/ui-popup.svg) · [settings](docs/ui-settings.svg).

## Documentation

- [Russian installation guide](ИНСТРУКЦИЯ.md)
- [Security policy](SECURITY.md)
- [Privacy notes](PRIVACY.md)
- [Contributing](CONTRIBUTING.md)
- Project license: `GPL-3.0-or-later` (see `LICENSE`)

## Requirements

- An OpenWrt router with nikki (Mihomo) installed and configured.
- A working VPN and a Mihomo proxy group to receive the added rules.
- `rpcd-mod-file` and `rpcd-mod-ucode`.
- GeoSite.dat for GeoSite category suggestions; domain-list functions may be available without it.

See the [installation guide](ИНСТРУКЦИЯ.md) for setup, configuration and removal. Review the scripts and router changes before running them. Installation changes OpenWrt configuration.

## Build

From the repository root, run:

```sh
python3 build.py
```

The script creates Chrome and Firefox ZIPs and a combined kit under `dist/`. The current script includes the Russian installation guide in the kit; it does not include an English guide.

Before a release, synchronize both manifest versions and the [changelog](CHANGELOG.md).

## Checks

Run `bash check.sh`. It checks JS and shell syntax, builds the archives and tests their integrity. These checks do not replace installation testing on a supported router and in browsers.

## Report an issue

Check existing issues before opening a new one. Include browser, OpenWrt and nikki versions, reproduction steps and redacted logs. Do not attach passwords, API secrets, credential-bearing URLs, full configurations or personal data.
