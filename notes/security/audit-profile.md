# Security audit profile

What a security audit of this repository starts from. It is the input of the
owner's `security-audit` method, which several repositories share and which is
kept outside this one. The page describes structure, assumptions and decisions.
It never names an open finding.

The repository builds the configuration panel and the Lovelace cards of
homematicip_local. The built files are committed in that repository and run in
the browser with the session of the Home Assistant user.

## Attackers

| Attacker                              | Has                                                   | In scope                          |
| ------------------------------------- | ----------------------------------------------------- | --------------------------------- |
| Author of a name on the CCU           | device, channel, link, program and variable names     | yes                               |
| Compromised or imitated CCU or daemon | labels, descriptions, messages, icons, links          | yes                               |
| Author of an imported configuration   | the JSON text of the import                           | yes                               |
| Home Assistant user without admin     | the cards and the WebSocket commands behind them      | the integration decides the right |
| Someone who changes a build tool      | the released files                                    | yes                               |

## Entry points

| Entry point                                | Protection to verify                                   | Code                                             |
| ------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------ |
| Texts from the integration                 | rendered by lit as text, no raw HTML                   | `packages/*/src/`                                |
| Links and image addresses                  | only expected schemes                                  | `packages/config-panel/`, `packages/status-card/` |
| Embedded editor of the daemon              | messages checked for origin, commands relayed narrowly | `packages/panel-api/`, `loom-device-editor.ts`   |
| Import, export, download                   | parsed as JSON, file name built safely                 | `packages/config-panel/`                         |
| Dangerous commands                         | asked before they run, sent once                       | `packages/config-panel/`                         |
| Release                                    | tag on `main`, pinned tools                            | `.github/workflows/`, `scripts/`                 |

## Slices

| #   | Slice    | Files                                                        | Last audit |
| --- | -------- | ------------------------------------------------------------ | ---------- |
| 1   | Browser  | `packages/*/src/`                                            | 2026-12-31, 7618dc9 |
| 2   | Delivery | `.github/`, `scripts/`, `package.json`, `package-lock.json`, build configuration | 2026-12-31, 7618dc9 |
