#!/bin/sh

export PLATFORM_URI=${PLATFORM_URI:-${ADMIN_PANEL_URI:-https://localhost:5025}}
export ADMIN_PANEL_URI=${ADMIN_PANEL_URI:-https://localhost:5005}
export CLIENT_ID=${CLIENT_ID:-octo-demo-app}
export APP_URI=${APP_URI:-https://localhost:4201}
# AB#10273: the tenant whose Runtime Browser the start route opens (data-app mode); empty keeps the demo app.
export DEFAULT_TENANT=${DEFAULT_TENANT:-}
envsubst < /usr/share/nginx/html/assets/config.template.json > /usr/share/nginx/html/assets/config.json
echo "Config file created."

nginx -g 'daemon off;'
