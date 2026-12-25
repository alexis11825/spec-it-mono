# Secret de Kubernetes `ecommerce-secrets`

**Fecha:** 24 de diciembre de 2026
**Script:** `scripts/k8s-secret.mjs` (`yarn k8s:secret`)
**Plantilla:** [`k8s/secrets.example.yaml`](../../k8s/secrets.example.yaml)

Los manifiestos de `k8s/` no contienen credenciales: los Deployments y
StatefulSets referencian el Secret `ecommerce-secrets` del namespace
`ecommerce` con `secretRef`. El objeto real se crea fuera del repositorio con
este runbook, sin escribir valores en disco ni en el historial de Git.

## Requisitos

- `kubectl` y un `kubeconfig` apuntando al clúster destino
  (`kubectl config current-context`).
- Namespace creado: `kubectl apply -f k8s/namespace.yaml`.
- Un fichero `.env` del entorno (`.env.staging`, `.env.production`) con todas
  las claves del Secret.

## Procedimiento

```bash
# 1) Validar sin tocar el clúster (no requiere kubectl y no imprime valores)
yarn k8s:secret --env-file .env.staging --dry-run

# 2) Crear o actualizar el Secret (el manifest va por stdin a kubectl apply -f -)
yarn k8s:secret --env-file .env.staging

# 3) Comprobar que el objeto existe y qué claves tiene (sin mostrar valores)
kubectl -n ecommerce get secret ecommerce-secrets \
  -o jsonpath='{.data}' | tr ',' '\n' | cut -d: -f1
```

El script falla si falta alguna clave requerida o si su valor es `CHANGE_ME`,
y no escribe ningún fichero temporal con secretos. Las variables ya presentes
en el entorno tienen prioridad sobre el fichero `.env` (útil para sobreescribir
`DB_HOST`, etc. sin editarlo).

## Claves

Requeridas:

- JWT: `JWT_SECRET`, `JWT_REFRESH_SECRET`
- PostgreSQL: `DB_USERNAME`, `DB_PASSWORD`
- Redis: `REDIS_PASSWORD`
- Odoo: `ODOO_URL`, `ODOO_DB`, `ODOO_USER`, `ODOO_API_KEY`
- EnZona: `ENZONA_MERCHANT_UUID`, `ENZONA_API_KEY`, `ENZONA_SECRET`,
  `CONSUMER_KEY`, `CONSUMER_SECRET`
- Aplicación: `SEED_USER_PASSWORD`
- Grafana: `GRAFANA_ADMIN_PASSWORD` (lo referencian `k8s/observability.yaml` y
  `docker-compose.staging.yml`)

Opcionales (se incluyen solo si tienen valor real): `JWT_SECRET_PREVIOUS`,
`JWT_REFRESH_SECRET_PREVIOUS` (rotación de JWT sin invalidar sesiones).

## Actualizar o rotar credenciales

1. Actualiza los valores en el `.env` del entorno.
2. Vuelve a ejecutar `yarn k8s:secret --env-file <fichero>`; el Secret se
   sustituye de forma atómica con `kubectl apply`.
3. Reinicia los workloads para que relean las variables (`envFrom` se lee al
   arrancar el pod):

```bash
kubectl -n ecommerce rollout restart \
  deployment/gateway deployment/product-service deployment/order-service \
  deployment/payment-service deployment/inventory-service \
  deployment/notification-service deployment/grafana
```

## Verificación rápida

- `kubectl -n ecommerce get secret ecommerce-secrets` debe mostrar
  `Opaque` con 16 claves (o 17–18 si hay claves `*_PREVIOUS`).
- `kubectl -n ecommerce get pods` sin `CreateContainerConfigError`.
- Si falta una clave referenciada por `secretKeyRef` (p. ej.
  `GRAFANA_ADMIN_PASSWORD`), el pod de Grafana no arranca; el `--dry-run` del
  script lo detecta antes de aplicar.
