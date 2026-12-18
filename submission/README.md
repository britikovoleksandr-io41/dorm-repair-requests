# Лабораторні роботи з Node.js

[Загальна специфікація](../spec.md) і [перевірки перед здачею](../standards/done.md).

Команди запускайте з кореня проєкту. Після клонування виконайте `npm ci`. Для перевірки хуків потрібна повна історія Git. Для тестів з PostgreSQL запустіть Docker і не задавайте `DATABASE_URL`, щоб тести працювали з окремою базою.

## ЛР1. Структура застосунку і Git-хуки

[Захист](lab01/DEFENSE.md), [PR №1](https://github.com/britikovoleksandr-io41/dorm-repair-requests/pull/1), [специфікація](lab01-spec.md), [аудит](lab01-audit.md), [ADR](../adr/0000-foundation.md)

```sh
npm run check
sh submission/verify-hooks.sh
```

## ЛР2. Заявки на ремонт і PostgreSQL

[Захист](lab02/DEFENSE.md), [PR №2](https://github.com/britikovoleksandr-io41/dorm-repair-requests/pull/2), [специфікація](lab02-spec.md), [аудит](lab02-audit.md), [вибір БД](../adr/0001-postgresql.md), [контекст запиту](../adr/0002-request-context.md)

```sh
npm run verify:db
```

[Тести заміни токена і прокрутки черги](verify-lab02.js) входять до `make test`.

## ЛР3. Тестування

[Захист](lab03/DEFENSE.md), [PR №3](https://github.com/britikovoleksandr-io41/dorm-repair-requests/pull/3), [специфікація](lab03-spec.md), [аудит](lab03-audit.md), [ADR](../adr/0005-testing-boundaries.md)

```sh
make test
make mutation
```

[Результати Stryker](../evidence/lab03-audit.md)

## ЛР4. CI/CD і розгортання на Render

[Захист](lab04/DEFENSE.md), [PR №4](https://github.com/britikovoleksandr-io41/dorm-repair-requests/pull/4), [специфікація](lab04-spec.md), [аудит](lab04-audit.md), [ADR](../adr/0003-container-staging.md)

```sh
make ci-negative
echo $?
```

Скрипт навмисно створює файл з помилкою форматування. Очікуваний код виходу — `2`. [Перевірка Render і Docker](../evidence/lab04-staging.md)

## ЛР5. Швидкість роботи черги і бібліотека

[Захист](lab05/DEFENSE.md), [PR №5](https://github.com/britikovoleksandr-io41/dorm-repair-requests/pull/5), [специфікація](lab05-spec.md), [аудит](lab05-audit.md), [ADR](../adr/0004-repair-queue.md)

```sh
make load
make profile
```

[Результати замірів](../evidence/lab05-analysis.md)

<details>
<summary>Коміти для повторної перевірки</summary>

- ЛР1. Сервер `f922923`, виправлення перевірки хуків `432c3bf`.
- ЛР2. Прототип `449e2de`, PostgreSQL `4becdf5`, курсор `f39b8e6`. На `449e2de` після збірки запустіть `node --test test/prototype.test.js`.
- ЛР3. Тести `30e1fd5`, обов'язкова перевірка Stryker `1a01bf3`.
- ЛР4. Початковий CI `4c6e18a`, виправлення `d52ef33`, перевірка заявки на Render `3d4286e`.
- ЛР5. Початкова версія `2486572`, індекс і бібліотека `4a81772`, версія з курсором `f39b8e6`.

Усі п'ять PR об'єднано з main. Виправлення за відгуком починаються після коміту `5b03c12`.

</details>

[Початкове завдання для AI](../ai/P01.md) і [дослівне обговорення 11 грудня](https://github.com/britikovoleksandr-io41/dorm-repair-requests/blob/e95f0cd425557c8729b3ca1f8de73cdafbe7bb18/ai/README.md#review).
