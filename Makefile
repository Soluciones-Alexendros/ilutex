.PHONY: lint test smoke build validate help i18n check-i18n check-ui check-version check-installed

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

validate: lint test smoke check-version check-installed ## Fachada local = quality + test + smoke + version + installed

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