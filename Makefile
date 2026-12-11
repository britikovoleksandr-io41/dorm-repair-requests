.PHONY: test mutation

test:
	npm run build
	node --test --experimental-test-coverage '--test-coverage-include=src/policy.js' --test-coverage-branches=100 test/policy.unit.test.js
	npm run smoke
	sh scripts/with-db.sh node --test --test-concurrency=1 test/concurrency.integration.test.js test/postgres-verification.test.js submission/verify-lab02.js test/e2e.test.js

mutation:
	npm exec -- stryker run

.PHONY: ci-negative
ci-negative:
	sh scripts/ci-negative.sh

.PHONY: load profile
load: export BENCH_MODE = load
profile: export BENCH_MODE = profile
# GNU Make 4 treats a leading "load " as a directive to load a plugin.
profile load:
	npm run build >&2
	env -u DATABASE_URL sh scripts/with-db.sh node bench/run.js "$$BENCH_MODE"
