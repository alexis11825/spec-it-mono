# API Documentation: Mockup Data Management

## Base URL
`http://localhost:3000/api`

## Authentication
All endpoints require authentication. Include a valid authentication token in the request headers.

## Authorization
Certain endpoints are restricted to senior developers and administrators only.

---

## Mockup Data Endpoints

### GET /mockup-data
Retrieve all mockup data entries.

**Query Parameters:**
- `status` (optional): Filter by status (active, obsolete)

**Response:**
```
[
  {
    "id": "string",
    "name": "string",
    "content": "object",
    "version": "number",
    "lastUpdated": "datetime",
    "lastUpdatedBy": "string",
    "status": "active|obsolete",
    "schemaId": "string" (optional)
  }
]
```

### GET /mockup-data/:id
Retrieve a specific mockup data entry by ID.

**Response:**
```
{
  "id": "string",
  "name": "string",
  "content": "object",
  "version": "number",
  "lastUpdated": "datetime",
  "lastUpdatedBy": "string",
  "status": "active|obsolete",
  "schemaId": "string" (optional)
}
```

### POST /mockup-data
Create a new mockup data entry.
- **Authorization Required**: Senior Developer or Administrator

**Request Body:**
```
{
  "name": "string",
  "content": "object"
}
```

**Response:**
```
{
  "id": "string",
  "name": "string",
  "content": "object",
  "version": 1,
  "lastUpdated": "datetime",
  "lastUpdatedBy": "string",
  "status": "active",
  "schemaId": null
}
```

### PATCH /mockup-data/:id
Update an existing mockup data entry.
- **Authorization Required**: Senior Developer or Administrator

**Request Body:**
```
{
  "name"?: "string",
  "content"?: "object",
  "status"?: "active|obsolete"
}
```

**Response:**
```
{
  "id": "string",
  "name": "string",
  "content": "object",
  "version": "number",
  "lastUpdated": "datetime",
  "lastUpdatedBy": "string",
  "status": "active|obsolete",
  "schemaId": "string" (optional)
}
```

### DELETE /mockup-data/:id
Delete a mockup data entry.
- **Authorization Required**: Senior Developer or Administrator

**Response:** No content (204)

### PATCH /mockup-data/:id/obsolete
Mark a mockup data entry as obsolete.
- **Authorization Required**: Senior Developer or Administrator

**Response:**
```
{
  "id": "string",
  "name": "string",
  "content": "object",
  "version": "number",
  "lastUpdated": "datetime",
  "lastUpdatedBy": "string",
  "status": "obsolete",
  "schemaId": "string" (optional)
}
```

---

## Data Schema Endpoints

### GET /data-schemas
Retrieve all data schema definitions.
- **Authorization Required**: Senior Developer or Administrator

**Response:**
```
[
  {
    "id": "string",
    "entityName": "string",
    "schemaDefinition": "object",
    "version": "number",
    "createdDate": "datetime"
  }
]
```

### GET /data-schemas/:id
Retrieve a specific data schema by ID.
- **Authorization Required**: Senior Developer or Administrator

**Response:**
```
{
  "id": "string",
  "entityName": "string",
  "schemaDefinition": "object",
  "version": "number",
  "createdDate": "datetime"
}
```

### POST /data-schemas
Create a new data schema definition.
- **Authorization Required**: Senior Developer or Administrator

**Request Body:**
```
{
  "entityName": "string",
  "schemaDefinition": "object"
}
```

**Response:**
```
{
  "id": "string",
  "entityName": "string",
  "schemaDefinition": "object",
  "version": 1,
  "createdDate": "datetime"
}
```

### PATCH /data-schemas/:id
Update an existing data schema.
- **Authorization Required**: Senior Developer or Administrator

**Request Body:**
```
{
  "entityName"?: "string",
  "schemaDefinition"?: "object"
}
```

**Response:**
```
{
  "id": "string",
  "entityName": "string",
  "schemaDefinition": "object",
  "version": "number",
  "createdDate": "datetime"
}
```

### DELETE /data-schemas/:id
Delete a data schema.
- **Authorization Required**: Senior Developer or Administrator

**Response:** No content (204)