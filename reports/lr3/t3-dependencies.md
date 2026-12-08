# LR3 T3 — залежності та статичні ворота

Версія коду: `f8d8b23`. Джерела: [npm before](t3-npm-audit-before.json), [npm after](t3-npm-audit-after.json), [NuGet before](t3-nuget-audit.log), [NuGet after](t3-nuget-audit-after.log), [backend rebuild](t3-backend-build.log), [frontend lint](t3-frontend-lint.log), [frontend build](t3-frontend-build.log).

| Ворота | T2 / до T3 | T3 результат |
|---|---|---|
| ESLint | 33 errors, 1 warning | 0, всі чинні правила залишено |
| npm audit | 2 moderate (`glob`/`minimatch`), 1 high (`tar`) | 0 відомих advisory, 368 залежностей у JSON звіті |
| NuGet audit | OpenMcdf 2.3.1, 2 moderate | 0 відомих advisory для чотирьох проєктів і поточних sources |
| Frontend | build проходив | TypeScript + Vite build проходить |
| Backend | build проходив | повний `Rebuild`: 0 errors, 70 warnings; старі nullable/unused warnings залишені |

`tar` оновлено до 8.1.5 через scoped override `@capacitor/cli`; `glob` до 15.0.2 через scoped override `rimraf`. Lockfile встановлено `npm ci`, веб-збірка та lint пройшли. Capacitor CLI 8.6.3 виконує `--version` і команду `ls`; Android sync/APK не запускався. [Advisory для tar](https://github.com/advisories/GHSA-jmj2-9c5q-vw73).

Транзитивний `OpenMcdf` через `FileSignatures` явно оновлено до 3.1.4 у `Application.csproj`; `dotnet restore` і rebuild пройшли. Поточна конфігурація image inspector використовує Png/Jpeg/Gif. [Advisory 1](https://github.com/advisories/GHSA-jxpf-xq2m-q525), [advisory 2](https://github.com/advisories/GHSA-5qwm-7pvp-w988). Реальний upload regression після major оновлення і Android packaging лишаються відкритими, бо ці шляхи не входили в локальний прогін. Нуль advisory означає відсутність відомих збігів у використаних каталогах, а не загальну відсутність уразливостей.
