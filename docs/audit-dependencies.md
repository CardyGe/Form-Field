# Dependency security audit

Audited 2026-12-22 with Node 25.8.1 and npm's current advisory database.

## Changes

- Pin Vite 8.3.6 → 8.3.7, the first patched release for critical [GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7). Its required Rolldown range changes from ~1.2.16 to ~1.2.18; the lock resolves 1.2.19 and its matching optional native/WASM packages and pluginutils.
- Refresh cross-spawn 7.0.6 → 7.1.2 within its consumers' existing compatible ranges. This clears the Windows command/argument injection advisories GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f. Consumers are builder-util and @electron/rebuild → @malept/cross-spawn-promise.
- No overrides, builder downgrade, or unrelated direct dependency updates.

## Remaining findings and reachability

Full audit falls from 12 affected packages (2 critical, 5 high, 5 moderate) to 10 (0 critical, 5 high, 5 moderate). Counts include parent packages inheriting dependency findings, rather than ten independent defects.

| Dependency | Remaining issue | Actual use and limit |
| --- | --- | --- |
| tar 7.5.22 | High archive extraction/parser/path traversal/resource exhaustion advisories; audit requires >=8.0.2 | app-builder-lib and @electron/rebuild → node-gyp use it during packaging/native dependency work. Malicious downloaded or supplied archives can affect the build host. Major 8 is outside the declared ^7 range; not forced. |
| plist 3.1.0 | High binary property-list parser recursion, GHSA-rwwr-mcmf-whxp; fixed >=5.0.1 | app-builder-lib, @electron/osx-sign and @electron/universal use plist for macOS packaging metadata. Locked 3.x implementation uses XML parsing; the advisory's binary-parser path was not demonstrated in this version. Retain the audit finding pending upstream clarification; this is not a proven exemption. Major 5 is outside the exact 3.1.0 requirement. |
| minimatch 9.0.9 / 10.2.6 | Moderate glob amplification and escaping behavior, GHSA-g3hv-75wg-m249 / GHSA-c859-jr93-m5j4; fixed outside these major ranges | @electron/universal and app-builder-lib process packaging file patterns. Repository-controlled patterns reduce exposure; third-party packaging inputs can change that. No forced major 11 update. |
| semver 7.7.4 | Moderate range parsing ReDoS, GHSA-rfgr-cjwv-66j6; fixed >=7.8.6 | app-builder-lib pins ~7.7.3, excluding 7.8.6. Build tooling parses version constraints; untrusted version strings can increase exposure. Other 7.x consumers already resolve 7.8.6. No override outside the parent's range. |

Inherited audit entries are @electron/osx-sign, @electron/universal, app-builder-lib, dmg-builder, electron-builder and electron-builder-squirrel-windows. The configured package command targets macOS arm64 directory output; universal merging and Windows Squirrel paths are not selected by that command. This does not establish that every shared builder path is unreachable.

The latest builder patch 26.18.1 was inspected: it still declares tar ^7.5.7, plist 3.1.0, minimatch ^10.2.5 and semver ~7.7.3. Updating it does not remove these constraints. npm's suggested downgrade to 25.1.0 is not accepted as evidence of a safe remedy. Follow up with upstream compatible fixes or a separately validated builder migration.

## Build tooling versus shipped code

All declared dependencies are devDependencies. Vite runs the development server and builds renderer assets; it is not an application runtime server. Both Vite configurations and scripts/dev.mjs bind development servers to 127.0.0.1, limiting network reachability, but the vulnerable version was still patched.

Builder tooling and the remaining vulnerable libraries are not imported by the application Electron modules; these use Electron, Node built-ins and local modules. The package configuration includes dist, Electron CJS modules (excluding tests), package.json and explicit resources. Renderer libraries such as React and Three are also devDependencies but are bundled into dist: devDependency classification alone does not prove absence from shipped code.

`npm audit --omit=dev` reports zero findings because there are no production dependency declarations. It does **not** audit the Electron/Chromium binary, generated renderer bundle, media binaries, downloaded camera models, or prove the contents of an app archive. No packaging or archive inspection was performed in this audit.

## Validation

- Install with lifecycle scripts disabled, avoiding Electron download/launch and install hooks.
- `npm run build`: TypeScript check and Vite production build passed; existing large-chunk warning remains.
- Load both Vite configuration files through Vite's API: passed.
- cross-spawn synchronous Node invocation preserving a normal argument with spaces and ampersand: passed on macOS. Windows behavior was not exercised.
- electron-builder CLI `--help`: passed; no packaging invoked.
- `npm ls cross-spawn tar semver plist minimatch vite`: valid dependency tree, patched critical packages confirmed.
- `npm audit --json`: expected nonzero status with the remaining findings above; `npm audit --omit=dev`: zero findings.

No GPU/Electron launch, packaging, user-data access or push was performed. These checks verify tooling compatibility and functional build output, not exploit resistance or platform packaging compatibility.
