# Grafana for a v1alpha4 deployment: the CloudWatch data source (the server's own role - no keys) and the WISSEN AWS App dashboard are
# baked in. Sign-up and anonymous access are off. The admin password is NOT here: it is a secret the deploy reads from SSM on the server
# (hosting.container.secrets: GF_SECURITY_ADMIN_PASSWORD -> an SSM SecureString parameter under /wissen/<environment>/<app>/).
FROM grafana/grafana-oss:11.2.0

COPY provisioning /etc/grafana/provisioning
COPY dashboards /etc/grafana/dashboards

ENV GF_AUTH_ANONYMOUS_ENABLED=false \
    GF_USERS_ALLOW_SIGN_UP=false \
    GF_ANALYTICS_REPORTING_ENABLED=false \
    GF_ANALYTICS_CHECK_FOR_UPDATES=false \
    GF_PATHS_PROVISIONING=/etc/grafana/provisioning

EXPOSE 3000
