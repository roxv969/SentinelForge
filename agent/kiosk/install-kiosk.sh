#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root (sudo)." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENT_SRC_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
INSTALL_DIR="/opt/sentinel-forge-agent"
SERVICE_FILE="/etc/systemd/system/sentinel-forge-agent.service"

mkdir -p "${INSTALL_DIR}"
cp -a "${AGENT_SRC_DIR}/." "${INSTALL_DIR}/"

if [[ -f "${INSTALL_DIR}/requirements.txt" ]] && command -v pip3 >/dev/null 2>&1; then
  pip3 install -r "${INSTALL_DIR}/requirements.txt" || true
fi

cat <<EOF > "${SERVICE_FILE}"
[Unit]
Description=SentinelForge Hardening Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=${INSTALL_DIR}
ExecStart=/usr/bin/python3 ${INSTALL_DIR}/main.py
Restart=always
RestartSec=5
Environment=PYTHONUNBUFFERED=1

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable sentinel-forge-agent.service
systemctl restart sentinel-forge-agent.service || true

cat <<EOF > "${INSTALL_DIR}/restart-kiosk.sh"
#!/usr/bin/env bash
systemctl restart sentinel-forge-agent.service
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://127.0.0.1:9090" >/dev/null 2>&1 &
fi
EOF
chmod +x "${INSTALL_DIR}/restart-kiosk.sh"

DESKTOP_FILE="${INSTALL_DIR}/Restart SentinelForge.desktop"
cat <<EOF > "${DESKTOP_FILE}"
[Desktop Entry]
Type=Application
Name=Restart SentinelForge
Comment=Restart SentinelForge Agent and Kiosk
Exec=${INSTALL_DIR}/restart-kiosk.sh
Terminal=false
Categories=Utility;
EOF
chmod +x "${DESKTOP_FILE}"

for home_dir in /home/*; do
  if [[ -d "${home_dir}/Desktop" ]]; then
    ln -sf "${DESKTOP_FILE}" "${home_dir}/Desktop/Restart SentinelForge.desktop"
  fi
done

echo "SentinelForge agent and kiosk installed at ${INSTALL_DIR}."
