Name:           ilutex
Version:        4.0.0
Release:        1%{?dist}
Summary:        iLutex — control cromático del teclado AERO X16 vía HID LampArray
License:        MIT
URL:            https://github.com/Soluciones-Alexendros/ilutex
Source0:        %{name}-%{version}.tar.gz
BuildRequires:  cargo
BuildRequires:  pnpm
BuildRequires:  nodejs
Requires:       webkit2gtk4.1
Requires:       gtk3
Recommends:     libayatana-appindicator
Suggests:       gettext

%description
CLI y mesa de luz (Tauri + WebKitGTK) para el teclado AERO X16 (HID LampArray).
La bandeja usa SNI (Ayatana en hosts compatibles) vía ilutex-gui-tray.

%prep
%autosetup

%build
cd apps/desktop && pnpm install --frozen-lockfile && pnpm build
cd ../..
cargo build --release --locked -p ilutex -p ilutex-desktop -p ilutex-tray --features ilutex-desktop/custom-protocol

%install
install -D -m755 target/release/ilutex %{buildroot}%{_bindir}/ilutex
install -D -m755 target/release/ilutex-gui %{buildroot}%{_bindir}/ilutex-gui
install -D -m755 target/release/ilutex-gui-tray %{buildroot}%{_bindir}/ilutex-gui-tray
install -D -m644 packaging/desktop/ilutex.desktop %{buildroot}%{_datadir}/applications/ilutex.desktop
install -D -m644 assets/icons/ilutex.svg %{buildroot}%{_datadir}/icons/hicolor/scalable/apps/ilutex.svg
install -D -m644 packaging/udev/70-ilutex.rules %{buildroot}%{_prefix}/lib/udev/rules.d/70-ilutex.rules
install -D -m644 packaging/tmpfiles.d/ilutex.conf %{buildroot}%{_prefix}/lib/tmpfiles.d/ilutex.conf
install -D -m644 packaging/sysusers.d/ilutex.conf %{buildroot}%{_prefix}/lib/sysusers.d/ilutex.conf
install -D -m644 packaging/systemd/ilutex.service %{buildroot}%{_userunitdir}/ilutex.service
install -D -m644 packaging/systemd/ilutex-animation@.service %{buildroot}%{_userunitdir}/ilutex-animation@.service
install -D -m644 packaging/systemd/ilutex-tray.service %{buildroot}%{_userunitdir}/ilutex-tray.service
install -D -m644 packaging/glib/org.alexendros.ilutex.gschema.xml %{buildroot}%{_datadir}/glib-2.0/schemas/org.alexendros.ilutex.gschema.xml
install -D -m644 LICENSE %{buildroot}%{_datadir}/licenses/%{name}/LICENSE

%files
%{_bindir}/ilutex
%{_bindir}/ilutex-gui
%{_bindir}/ilutex-gui-tray
%{_datadir}/applications/ilutex.desktop
%{_datadir}/icons/hicolor/scalable/apps/ilutex.svg
%{_prefix}/lib/udev/rules.d/70-ilutex.rules
%{_prefix}/lib/tmpfiles.d/ilutex.conf
%{_prefix}/lib/sysusers.d/ilutex.conf
%{_userunitdir}/ilutex.service
%{_userunitdir}/ilutex-animation@.service
%{_userunitdir}/ilutex-tray.service
%{_datadir}/glib-2.0/schemas/org.alexendros.ilutex.gschema.xml
%license LICENSE

%changelog
* Tue Dec  1 2025 Alexendros <operaciones@alexendros.dev> - 4.0.0-1
- Mesa Tauri + bandeja SNI (ilutex-gui-tray); retira GUI Python del paquete.

* Sun Nov 16 2025 Alexendros <operaciones@alexendros.dev> - 2.5.0-1
- Empaquetado RPM para ilutex (candidato; no acreditado hasta prueba en Fedora).