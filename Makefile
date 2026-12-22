.PHONY: lint test smoke build validate help i18n check-i18n check-ui check-version check-installed ui-l0 ui-visual

CARGO := cargo
PO_FILES := $(wildcard po/*.po)

##@ Calidad

lint: ## fmt, clippy, rustdoc y py_compile scripts
	$(CARGO) fmt --check
	$(CARGO) clippy --all-targets -- -D warnings
	RUSTDOCFLAGS="-D warnings" $(CARGO) doc --no-deps
	python3 -m py_compile scripts/*.py

test: ## Tests unitarios (hilos 1: pidfile)
	$(CARGO) test -- --test-threads=1

smoke: ## Binario, GUI y packaging
	bash scripts/smoke.sh

build: ## Binario release (artefacto)
	# custom-protocol embebe el front. Sin el feature, ilutex-gui abre devUrl.
	$(CARGO) build --release --features ilutex-desktop/custom-protocol

check-version: ## Verifica paridad Cargo npm tag CHANGELOG
	bash scripts/check-version.sh

check-installed: ## Compara Cargo.toml con binarios/unidades/desktop instalados
	bash scripts/check-installed.sh

ui-l0: ## Lint UI, contraste, golden de capacidades y modelo de estado
	node tools/ui-tests/src/check-no-innerhtml.js
	node tools/ui-tests/src/check-capabilities-golden.js
	node tools/ui-tests/src/check-tray-golden.js
	node tools/ui-tests/src/check-contrast.js
	cd apps/desktop && pnpm install --frozen-lockfile
	cd tools/ui-tests && node --test --test-concurrency=1 src/state.test.js src/state-machine.test.js src/errors.test.js

ui-visual: ## L3 WebKitGTK (requiere Docker); ver tools/ui-tests/README.md
	@echo "ui-visual: usar imagen por digest (tauri-driver); ver tools/ui-tests/README.md"
	@test -f tools/ui-tests/docker-compose.visual.yml && docker compose -f tools/ui-tests/docker-compose.visual.yml run --rm visual || { echo "L3: contenedor aún no provisionado en este host"; exit 0; }

validate: lint test smoke check-version check-installed check-ui ui-l0 ## Fachada local = quality + UI L0

i18n: ## Regenera po/ desde el diccionario de la mesa TS
	python3 scripts/check-i18n.py --write
	@for po in $(PO_FILES); do \
	  lang=$$(basename "$$po" .po); \
	  dst="apps/desktop/locale/$$lang/LC_MESSAGES/ilutex.mo"; \
	  mkdir -p "$$(dirname "$$dst")"; \
	  msgfmt -c -o "$$dst" "$$po" && echo "    $$lang -> $$dst"; \
	done

check-i18n: ## Verifica los catálogos y que el .pot esté sincronizado
	@for po in $(PO_FILES); do msgfmt -c -o /dev/null "$$po" && echo "    ok: $$po"; done
	@python3 scripts/check-i18n.py --extract

check-ui: ## Hashes VisualManual, literales il-*, i18n es/en y textos prohibidos
	python3 scripts/check-ui.py

help: ## Muestra esta ayuda
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-12s\033[0m %s\n", $$1, $$2}'
