# Grafana for a v1alpha4 deployment: the CloudWatch data source (the server's own role - no keys) and the WISSEN AWS App dashboard are
# baked in. Sign-up and anonymous access are off (grafana.ini). The admin password is NOT here: it is a secret the deploy reads from SSM
# on the server (hosting.container.secrets: GF_SECURITY_ADMIN_PASSWORD -> an SSM SecureString parameter).
FROM grafana/grafana-oss:13.0.2

# latest Alpine fixes (the image scan blocks fixable CRITICAL findings); back to the image's own user below
USER root
RUN apk upgrade --no-cache

# Amazon Managed Service for Prometheus (Grafana 12+ reads it through AWS's own data source plugin). Installed OUTSIDE /var/lib/grafana:
# an EC2 deploy mounts a volume there, which would hide it. Only used when AMP_QUERY_URL is set (an EKS file with a prometheusWorkspace).
RUN mkdir -p /etc/grafana/plugins  && grafana cli --pluginsDir /etc/grafana/plugins plugins install grafana-amazonprometheus-datasource  && chown -R 472:0 /etc/grafana/plugins

COPY grafana.ini /etc/grafana/grafana.ini
COPY provisioning /etc/grafana/provisioning
COPY dashboards /etc/grafana/dashboards

# the image's own non-root grafana user (uid 472), stated explicitly
USER 472
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
