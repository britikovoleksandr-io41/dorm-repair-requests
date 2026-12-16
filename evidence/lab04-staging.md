# Перевірка GitHub і staging

## Перевірка в GitHub Actions · 4 грудня 2026

Для `main` і базової гілки [PR ЛР4](https://github.com/britikovoleksandr-io41/dorm-repair-requests/pull/4) діє [правило обов’язкового PR та перевірки Verify](https://github.com/britikovoleksandr-io41/dorm-repair-requests/rules/28767804). Правило поширюється й на адміністратора.

У коміті `c1a53d8` навмисно додано невідформатований файл `src/ci-format-probe.js`. Prettier вказав на цей файл, крок `npm run check` повернув код 1, а GitHub для цього SHA повернув `mergeStateStatus: BLOCKED`. [Журнал невдалого Verify](https://github.com/britikovoleksandr-io41/dorm-repair-requests/actions/runs/47386392014/job/145227737050).

Тестовий файл вилучено наступним комітом. Результати запусків для поточної ревізії наведено у [Checks PR ЛР4](https://github.com/britikovoleksandr-io41/dorm-repair-requests/pull/4/checks). Публічне розгортання перевіряється окремо.

[Успішна перевірка після виправлення](https://github.com/britikovoleksandr-io41/dorm-repair-requests/actions/runs/47386546431/job/145228273384) · [Деплой ЛР4](https://github.com/britikovoleksandr-io41/dorm-repair-requests/actions/runs/47401872466/job/145282827847). На `c33d826` журнал підтверджує версію і готовність. Він не містить історії тестової заявки.

## Публічна перевірка 11.12.2026

- [Версія](https://dorm-repairs-britikov-lab04.onrender.com/version) повернула `5b03c12c1b920244ce9b144fd5ccef647947b062` після злиття ЛР5.
- [Готовність](https://dorm-repairs-britikov-lab04.onrender.com/ready) повернула `ready`, [стан процесу](https://dorm-repairs-britikov-lab04.onrender.com/health) — `ok`.

## Сценарій на Render після злиття PR #6 · 12.12.2026 за Києвом

У [першій спробі](https://github.com/britikovoleksandr-io41/dorm-repair-requests/actions/runs/48892429872/job/150362885549) запуску `48892429872` крок `Verify resident and technician repair on staging` завершився до створення заявки з помилкою `Missing staging credentials, URL or SHA`.

У [другій спробі](https://github.com/britikovoleksandr-io41/dorm-repair-requests/actions/runs/48892429872/job/150370356971) на тій самій ревізії `8353a6f` крок пройшов. Мешканець створив заявку, майстер знайшов її в черзі, взяв у роботу й закрив. Мешканець перечитав усі три стани. Нижче наведено рядок виводу `node scripts/verify-staging.js` з часом GitHub Actions у UTC.

```text
2026-12-11T23:05:21.4596355Z {"sha":"8353a6f5cf9c6c8b9741810857019ead5b73a675","requestId":"ad0ce776-756b-483a-adf1-aafacd909d10","history":["open","in_progress","resolved"],"queue":true,"ready":true}
```

## Перевірка після деплою

[Render Blueprint](../render.yaml) описує цільову конфігурацію Git-сервісу. На Render потрібні `DATABASE_URL`, `ACTOR_TOKENS` і заздалегідь створені тестові актори. У середовищі GitHub staging потрібні `STAGING_DEPLOY_SOURCE=git`, `STAGING_URL`, секрети `RENDER_DEPLOY_HOOK`, `STAGING_RESIDENT_TOKEN` і `STAGING_TECHNICIAN_TOKEN`. Відсутні токени призводять до помилки перевірки сценарію. Раннер не має доступу до PostgreSQL стенда.

Після звірки SHA та готовності [workflow](../.github/workflows/verify.yml) запускає `node scripts/verify-staging.js` з `EXPECTED_SHA` цього push. Скрипт створює одну тестову заявку, знаходить її в черзі майстра, призначає, закриває, перечитує історію як мешканець та повторно звіряє SHA. У stdout потрапляють SHA, ID, стани та результат перевірок. [Умова перемикання трафіку](../adr/0003-container-staging.md) описує поведінку Render. Застосування Blueprint до чинного сервісу й безперервність трафіку у конкретному деплої окремо не спостерігались.

## Локальна перевірка

У `4c6e18a` з’явився CI, у `d52ef33` виправлено контекст job і перевірку комітів. [Початковий журнал](lab04-ci-local.txt) · [Негативний прогін](lab04-ci-negative.txt).

На ревізії `f39b8e6` команда `sh scripts/verify-container.sh "$image" "$sha"` із локальним образом, зібраним через `docker build --build-arg APP_SHA="$sha" -t "$image" .`, дала наведений нижче результат. Перший запуск застосував міграцію та відхилив відсутніх акторів. Після їх додавання той самий скрипт HTTP-перевірки пройшов у Docker.

```text
GET /ready {"status":"ready"}
GET /version {"sha":"f39b8e6d2123588ea0bf1a1bcfd4a56b6b878fa5"}
Container HTTP repair journey passed
{"sha":"f39b8e6d2123588ea0bf1a1bcfd4a56b6b878fa5","requestId":"7b2bed6b-5e0e-442c-99d6-b6ead2cb7a12","history":["open","in_progress","resolved"],"queue":true,"ready":true}
GET /ready with PostgreSQL stopped: 503
GET /health with PostgreSQL stopped: 200
```
