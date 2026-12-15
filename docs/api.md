# Documentacion de API - FormacionPro

La especificacion formal esta en [openapi.yaml](./openapi.yaml). Tambien puedes visualizarla abriendo [swagger.html](./swagger.html) (servido desde un servidor HTTP local) o importando [postman-collection.json](./postman-collection.json) en Postman/Insomnia.

## Contrato de Endpoints

| Metodo | Ruta | Acceso | Descripcion |
|---|---|---|---|
| `GET` | `/api` | Publico | Indice JSON de la API con estado y lista de endpoints |
| `GET` | `/api/healthz` | Publico | Health check para smoke tests post-deploy |
| `GET` | `/api/workshops` | Publico | Lista paginada (`limit`, `cursor`, `category`, `status`) |
| `GET` | `/api/workshops/{id}` | Publico | Detalle del taller + URL firmada del brochure si existe |
| `POST` | `/api/workshops` | Admin JWT | Crea un taller y emite `WORKSHOP_CREATED` en EventBridge |
| `PUT` | `/api/workshops/{id}` | Admin JWT | Actualiza taller y emite `WORKSHOP_UPDATED` / `WORKSHOP_CANCELLED` |
| `DELETE` | `/api/workshops/{id}` | Admin JWT | Elimina taller y registros asociados (`204 No Content`) |
| `POST` | `/api/workshops/{id}/register` | Student/Admin JWT | Inscripcion idempotente (201 nuevo, 200 ya inscrito, 409 lleno/cancelado) |
| `POST` | `/api/workshops/{id}/brochure-url` | Admin JWT | Genera presigned S3 PUT URL (300s) para subir PDF/imagen |
| `GET` | `/api/me/registrations` | Student/Admin JWT | Lista talleres donde el usuario esta inscrito |

## Formato de Errores (`application/problem+json`)

Todos los errores de aplicacion siguen RFC 7807:

```json
{
  "type": "https://formacionpro.dev/problems/422",
  "title": "Validation Failed",
  "status": 422,
  "detail": "One or more fields are invalid",
  "instance": "/workshops",
  "errors": [
    { "field": "endAt", "message": "endAt must be strictly after startAt" }
  ]
}
```

## Ejemplos con `curl`

### 1. Health Check
```bash
curl -s https://<CLOUDFRONT_DOMAIN>/api/healthz
```

### 2. Listar Talleres con Filtro y Paginacion
```bash
curl -s "https://<CLOUDFRONT_DOMAIN>/api/workshops?category=Cloud&limit=5"
```

### 3. Crear Taller (Admin)
```bash
curl -X POST https://<CLOUDFRONT_DOMAIN>/api/workshops \
  -H "Authorization: Bearer <COGNITO_ID_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Serverless Pro con AWS CDK",
    "description": "Taller practico de arquitectura serverless en produccion.",
    "category": "Cloud",
    "location": "Online (Sala 1)",
    "startAt": "2026-12-28T15:00:00.000Z",
    "endAt": "2026-12-28T17:30:00.000Z",
    "capacity": 30
  }'
```

### 4. Inscribirse a un Taller (Idempotente)
```bash
curl -X POST https://<CLOUDFRONT_DOMAIN>/api/workshops/<WORKSHOP_ID>/register \
  -H "Authorization: Bearer <COGNITO_ID_TOKEN>"
```
