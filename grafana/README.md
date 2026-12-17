# Grafana on a server in AWS (v1alpha4)

An app repository like any other: publish it to the local Git server and name it in the `application:` / `applications:` part of a
v1alpha4 file. The pipeline clones it, scans it, builds the image, pushes it to ECR and deploys it by digest to your EC2 server.

What is in the image: the CloudWatch data source (the server's own role) and the wissencloudhyperscalermarketplace AWS App dashboard. No password and no keys.

## What the file needs (documentation - the demo file is not changed)

```yaml
# infrastructure: (sections in the fixed order)
    certificates:                    # self-signed: encrypted, browsers show a warning (no domain needed)
      - { name: cert-self, commonName: grafana.internal, validityDays: 365 }
    iamRoles:
      - name: role-grafana
        trust: ec2.amazonaws.com
        permissionsBoundaryArn: arn:aws:iam::<account>:policy/wissencloudhyperscalermarketplace-workload-boundary
        managedPolicies: [ arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore ]
        inlinePolicies:
          - { name: ecr-pull, actions: [ecr:GetAuthorizationToken, ecr:BatchGetImage, ecr:GetDownloadUrlForLayer], resources: ['*'] }
          - { name: read-secrets, actions: [ssm:GetParameter], resources: ['*'] }
          - { name: cloudwatch-read, actions: [cloudwatch:GetMetricData, cloudwatch:ListMetrics, cloudwatch:DescribeAlarms, logs:StartQuery, logs:GetQueryResults, logs:DescribeLogGroups, logs:GetLogEvents, tag:GetResources], resources: ['*'] }
    loadBalancers:
      - name: lb
        # ... listeners: http-80 { defaultAction: { redirectToHttps: true } }, https-443 { certificate: cert-self, defaultAction: { forward: tg-grafana } }
# application:
    hosting:
      type: ec2-docker
      host: grafana-host
      exposedBy: lb
      container:
        port: 3000
        restart: always
        secrets: { GF_SECURITY_ADMIN_PASSWORD: { ssmParameter: /wissencloudhyperscalermarketplace/development/grafana/admin-password } }
        volumes: [ { name: data, path: /var/lib/grafana, uid: 472 } ]   # users and settings survive a redeploy
    runtime: { port: 3000, healthPath: /api/health }
```

## Before the first deploy

1. Store the admin password once, as a SecureString (never in a file or the YAML):
   `aws ssm put-parameter --name /wissencloudhyperscalermarketplace/development/grafana/admin-password --type SecureString --value '<a strong password>' --region ap-south-1`
2. Your AWS admin must allow the CloudWatch read actions in the permissions boundary `wissencloudhyperscalermarketplace-workload-boundary`
   (`openchoreo-config/aws/iam/workload-boundary-policy.json`, statement `CloudWatchReadOnlyForDashboards`) - otherwise the role above cannot read.
3. The container logs go to `/wissen/<environment>/<app>`: create that log group in the file.

The sign-in is the shared admin login over a self-signed HTTPS address. For real users use a trusted certificate and single sign-on.
