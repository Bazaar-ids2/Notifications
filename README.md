# Notifications Service

Microservicio de gestión, persistencia y envío de notificaciones para la plataforma **Bazaar**. Construido con **NestJS (Node.js)** y **MongoDB**, integrado con **RabbitMQ** para mensajería asincrónica, **Upstash Redis** para la de-duplicación idempotente de notificaciones y **Firebase Cloud Messaging (FCM)** para la entrega push en dispositivos móviles.

El servicio está desplegado y accesible públicamente en: [https://notifications-ovqf.onrender.com](https://notifications-ovqf.onrender.com)

---

## Diseño de Arquitectura

El microservicio actúa como consumidor de eventos publicados por otros servicios (como `Products` y `Orders`) y expone endpoints HTTP para la administración del historial de notificaciones y el registro de tokens de dispositivos móviles por usuario.

![Arquitectura](./img/architecture.jpg)

---

## Tabla de contenidos

- [Stack Tecnológico](#stack-tecnológico)
- [Estructura del Proyecto](#estructura-del-proyecto)
- [Instalación y Configuración](#instalación-y-configuración)
- [Variables de Entorno](#variables-de-entorno)
- [Endpoints y Eventos de Mensajería](#endpoints-y-eventos-de-mensajería)
- [Decisiones de Diseño e Implementación](#decisiones-de-diseño-e-implementación)
  - [De-duplicación de Eventos con Redis](#de-duplicación-de-eventos-con-redis)
  - [Persistencia Orientada a Documentos con MongoDB](#persistencia-orientada-a-documentos-con-mongodb)
  - [Flujo de Procesamiento y Tolerancia a Fallos](#flujo-de-procesamiento-y-tolerancia-a-fallos)
  - [Monitoreo y Métricas](#monitoreo-y-métricas)
- [Estructura de Modelos (MongoDB/Mongoose)](#estructura-de-modelos-mongodbmongoose)
- [Pruebas y Cobertura (Tests)](#pruebas-y-cobertura-tests)
- [Pruebas de Carga y Estrés (Stress Testing)](#pruebas-de-carga-y-estrés-stress-testing)

---

## Stack Tecnológico

| Tecnología                     | Uso                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------- |
| **NestJS 11**                  | Framework web y de microservicios empresarial para Node.js                          |
| **Node.js / TypeScript**       | Entorno de ejecución y lenguaje tipado                                              |
| **MongoDB 7.2 / Mongoose**     | Base de datos principal de persistencia orientada a documentos                      |
| **Upstash Redis**              | De-duplicación idempotente basada en HTTP/REST sin sobrecarga de sockets TCP        |
| **RabbitMQ**                   | Message Broker para comunicación asincrónica reactiva entre microservicios          |
| **Firebase Admin SDK**         | Integración con Firebase Cloud Messaging (FCM) para el envío push                   |
| **Prometheus (`prom-client`)** | Instrumentación de métricas de negocio y rendimiento expuestas en `/metrics`        |
| **Vitest / Testcontainers**    | Suite de tests ultra-rápida con contenedores de Docker efímeros para bases de datos |

---

## Estructura del Proyecto

La arquitectura interna del proyecto sigue los patrones modulares recomendados por NestJS, separando responsabilidades por dominio:

```
src/
├── app.module.ts                         # Módulo raíz de la aplicación
├── main.ts                               # Punto de entrada / Configuración de Express y RMQ
├── common/
│   └── interceptors/
│       └── metrics.interceptor.ts        # Interceptor para instrumentar duración de requests HTTP
├── config/
│   ├── configuration.ts                  # Carga y mapeo de variables de entorno
│   └── env.enum.ts                       # Claves tipadas de configuración
├── fcm-tokens/                           # Dominio de tokens FCM
│   ├── dto/                              # DTOs de validación de entrada
│   ├── schemas/                          # Esquemas Mongoose para persistencia de tokens
│   ├── fcm-tokens.controller.ts          # Controlador HTTP para registro de dispositivos
│   ├── fcm-tokens.module.ts
│   ├── fcm-tokens.repository.ts          # Abstracción de acceso a datos de tokens
│   └── fcm-tokens.service.ts             # Lógica de negocio para administración de tokens
├── health/                               # Módulo de Health Check
│   ├── health.controller.ts              # Endpoint /health
│   ├── health.module.ts
│   └── health.service.ts                 # Integración de checks para MongoDB, Redis y RabbitMQ
├── mongodb/                              # Configuración global del cliente de base de datos
│   ├── mongodb.module.ts
│   └── mongodb.service.ts
├── notifications/                        # Dominio principal de notificaciones
│   ├── base/                             # Modelos base compartidos
│   ├── dto/                              # Estructuras de validación (entrada y paginación)
│   ├── enums/                            # Enumerativos de categoría y estado
│   ├── schemas/                          # Esquemas Mongoose para persistencia de notificaciones
│   ├── notifications.controller.ts       # Consumo de colas de RMQ y endpoints HTTP de notificaciones
│   ├── notifications.module.ts
│   ├── notifications.repository.ts
│   └── notifications.service.ts
└── redis/                                # Módulo global del cliente REST Redis (Upstash)
    └── redis.module.ts
```

---

## Instalación y Configuración

### Pre-requisitos

- **Node.js** v20 o superior
- **Docker** (opcional, requerido para tests de integración mediante Testcontainers)

### 1. Instalar dependencias

```bash
npm install
```

### 2. Variables de entorno

Crear un archivo `.env` en la raíz del proyecto configurando las credenciales necesarias (ver tabla en la siguiente sección).

### 3. Levantar en entorno de desarrollo local

```bash
npm run dev
```

La aplicación iniciará en `http://localhost:3001` y se conectará automáticamente a las instancias configuradas de RabbitMQ, MongoDB y Redis.

### 4. Compilar y ejecutar para producción

```bash
npm run build
npm run start
```

---

## Variables de Entorno

| Variable                   | Requerido            | Descripción                                                                     |
| -------------------------- | -------------------- | ------------------------------------------------------------------------------- |
| `PORT`                     | No (Default: `3001`) | Puerto del servidor HTTP local.                                                 |
| `AMQP_URL`                 | **Sí**               | URL de conexión de RabbitMQ (ej. `amqp://...` o `amqps://...`).                 |
| `UPSTASH_REDIS_REST_URL`   | **Sí**               | URL de la API HTTP REST provista por la consola de Upstash.                     |
| `UPSTASH_REDIS_REST_TOKEN` | **Sí**               | Token de autorización de Upstash para la API HTTP REST.                         |
| `MONGO_URI`                | **Sí**               | URI de conexión a la base de datos MongoDB.                                     |
| `FIREBASE_SERVICE_ACCOUNT` | **Sí**               | Objeto JSON completo con las credenciales de la cuenta de servicio de Firebase. |

---

## Endpoints y Eventos de Mensajería

### Consumo de Eventos (RabbitMQ)

El microservicio se conecta a la cola `notifications_queue` de RabbitMQ.

- **Patrón:** `send_notification`
- **Payload:** `NotificationRequestDto`
  ```json
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "userId": "user_123",
    "title": "Stock Bajo",
    "body": "El producto 'Taza de Cerámica' tiene poco stock.",
    "category": "low_stock",
    "metadata": {
      "productId": "prod_abc",
      "currentStock": 2
    }
  }
  ```
- **Nota técnica:** El deserializador intercepta los payloads directamente sobre la cola de RabbitMQ, de modo que los productores pueden publicar strings JSON planos sin necesidad de acoplarse al protocolo interno de envoltura del framework NestJS (`pattern`/`data`).

### Endpoints HTTP de Notificaciones (`/notifications`)

Todos los endpoints HTTP requieren la cabecera `X-User-Id` inyectada por el API Gateway (Kong) para verificar la identidad del cliente.

| Método  | Path                        | Cabecera Obligatoria | Descripción                                                                         |
| ------- | --------------------------- | -------------------- | ----------------------------------------------------------------------------------- |
| `GET`   | `/notifications`            | `X-User-Id`          | Obtiene la lista de notificaciones del usuario de forma paginada (`page`, `limit`). |
| `GET`   | `/notifications/sent-count` | `X-User-Id`          | Retorna la cantidad de notificaciones que poseen el estado `SENT`.                  |
| `GET`   | `/notifications/:id`        | `X-User-Id`          | Obtiene la información detallada de una notificación específica por su ID.          |
| `PATCH` | `/notifications/:id/status` | `X-User-Id`          | Modifica el estado de una notificación (ej. a `read`).                              |
| `POST`  | `/notifications/read-all`   | `X-User-Id`          | Marca todas las notificaciones pendientes de este usuario como leídas (`READ`).     |

### Endpoints HTTP de Dispositivos (`/fcm-tokens`)

| Método | Path          | Cabecera Obligatoria | Descripción                                                                                                                |
| ------ | ------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/fcm-tokens` | `X-User-Id`          | Registra o actualiza el token FCM (`token` en el body) del dispositivo móvil del usuario para poder enviarle alertas push. |

### Salud y Métricas

- `GET /health`: Ejecuta validaciones de salud en tiempo real contra MongoDB, Redis (mediante comando `PING`) y RabbitMQ.
- `GET /metrics`: Expone métricas nativas e instrumentadas de Prometheus:
  - `notifications_total`: Contador categorizado por estado (`success`, `duplicate`, `error`) y categoría (`low_stock`, `order_status_changed`, etc.).
  - `active_notifications_processing`: Gauge del número de eventos que se están procesando actualmente en background.
  - `http_request_duration_seconds`: Histograma de tiempos de respuesta del API HTTP.

---

## Decisiones de Diseño e Implementación

### De-duplicación de Eventos con Redis

Para garantizar la **idempotencia** y prevenir alertas repetidas ante posibles reintentos de red del broker de mensajería (RabbitMQ) o fallas transitorias de los publicadores:

1.  **Validación de Clave:** Ante la llegada de un evento, se consulta en Redis la existencia de la clave `notif:<id_notificacion>`.
2.  **Descarte:** Si existe, el mensaje se descarta de forma segura, incrementando el contador de duplicados y confirmando el mensaje (`ack`) a la cola para evitar atascos.
3.  **Persistencia y TTL:** Si es un evento nuevo, se almacena en base de datos, se envía a FCM y finalmente se registra en Redis setando la clave con un **TTL de 1 hora (3600 segundos)**. Esto limita el consumo de memoria en memoria caché mientras resguarda al usuario de duplicaciones recurrentes en ventanas críticas de tiempo.

### Persistencia Orientada a Documentos con MongoDB

La elección de MongoDB como base de datos de persistencia responde a criterios de arquitectura específicos:

- **Polimorfismo:** Las notificaciones poseen naturalezas heterogéneas. La metadata de una alerta de bajo stock difiere de la de una orden de compra enviada. Un esquema NoSQL estructurado en documentos simplifica la serialización directa de payloads flexibles dentro del campo `metadata`.
- **Eficiencia de Lectura:** El historial de notificaciones y los tokens FCM de los dispositivos se almacenan agrupados dentro de un único documento maestro por usuario (donde el ID del documento es el ID de usuario). Esto asegura que la consulta de la aplicación para listar notificaciones se resuelva en una única consulta indexada en memoria, eliminando operaciones costosas de `JOIN` relacionales.
- **Bajo acoplamiento:** Los datos históricos de notificaciones no forman parte de flujos transaccionales ACID con otros servicios del sistema de compras o stock.

### Flujo de Procesamiento y Tolerancia a Fallos

1.  **Estados de la Notificación:** Las notificaciones nacen en MongoDB con estado `PENDING`. Si Firebase confirma la entrega multicast, cambian a `SENT`.
2.  **Garantía de Entrega (Manual Acks):** La cola se suscribe sin auto-confirmación (`noAck: false`). Ante excepciones durante el procesamiento, se envía un `nack` reencolando el mensaje **solo una vez** (validando la bandera `redelivered`). Si falla por segunda vez, se descarta para prevenir bucles infinitos de procesamiento fallido.
3.  **Limpieza de tokens FCM inválidos:** Si el SDK de Firebase retorna un código de error de tipo `messaging/invalid-registration-token` (debido a expiración del token o desinstalación del app en el dispositivo), el token es removido preventivamente de MongoDB para optimizar los recursos en el siguiente envío de notificaciones push.

---

## Estructura de Modelos (MongoDB/Mongoose)

### Colección `fcm_tokens`

```typescript
{
  _id: string;            // ID del usuario (clave primaria del documento)
  tokens: [
    {
      token: string;      // Token único del dispositivo
      updatedAt: Date;    // Fecha de registro/actualización del token
    }
  ]
}
```

### Colección `user-notifications`

```typescript
{
  _id: string;            // ID del usuario (clave primaria del documento)
  notifications: [
    {
      _id: string;        // UUID v4 único del evento de notificación
      title: string;      // Título de la notificación
      body?: string;      // Cuerpo de la notificación
      category: string;   // Tipo: low_stock, order_status_changed, low_stock_in_wishlist
      status: string;     // Estado: pending, sent, read
      metadata: Object;   // JSON con datos contextuales variables
      createdAt: Date;
      updatedAt: Date;
    }
  ]
}
```

---

## Pruebas y Cobertura (Tests)

El microservicio utiliza **Vitest** como motor de ejecución de pruebas. La suite incluye tests unitarios, de repositorio y de integración extremo a extremo (E2E).

Durante la fase de pruebas de base de datos e integración, se utiliza **Testcontainers** para levantar automáticamente contenedores locales efímeros de MongoDB en Docker, asegurando que las pruebas corran en entornos idénticos a producción y completamente aislados de la base de datos física de desarrollo.

- **Ejecutar pruebas:**
  ```bash
  npm run test
  ```
- **Análisis de cobertura:**
  ```bash
  npm run test:cov
  ```

Cobertura actual del microservicio: [![codecov](https://codecov.io/gh/Bazaar-ids2/Notifications/branch/main/graph/badge.svg?token=F4C21LAKV5)](https://codecov.io/gh/Bazaar-ids2/Notifications)

---

## Pruebas de Carga y Estrés (Stress Testing)

Para garantizar la resiliencia del microservicio bajo distintas condiciones de tráfico, se diseñó e implementó una suite de pruebas automatizada con dos perfiles de carga (Carga y Estrés).

Las pruebas utilizan **Artillery** para simular tráfico HTTP y un publicador de **RabbitMQ** para saturar el procesamiento asincrónico. Para evitar límites de cuota, costos de red o bloqueos de cuentas en servicios de producción, las pruebas corren en un entorno aislado bajo un **modo de simulación (`MOCK_SERVICES=true`)** que inyecta latencias de red realistas:
*   **Upstash Redis**: Simulación de **15 ms** de latencia por consulta de base de datos.
*   **Firebase Cloud Messaging (FCM)**: Simulación de **100 ms** de latencia por entrega multicast.
*   **MongoDB local (v4.4)**: Levantado en Docker para evitar fallos de compatibilidad por instrucciones AVX en CPU virtualizadas.

---

### 1. Perfil de Carga (Load Test)

Simula un flujo de concurrencia normal y esperado en producción.

#### A. Ingestión Asincrónica (RabbitMQ)
Se inyectaron **2,000 mensajes** en la cola `notifications_queue` en **0.04 segundos** (tasa de envío de **44,444 msg/seg**).
```
Consumed: 0 / 2000 messages (Elapsed: 1s, Current rate: 0 msg/sec)
...
Consumed: 6 / 2000 messages (Elapsed: 6s, Current rate: 4 msg/sec)
Consumed: 2000 / 2000 messages (Elapsed: 7s, Current rate: 1994 msg/sec)
All messages consumed and processed!
```
- **Análisis**: Se observa un calentamiento inicial de 4 segundos debido a la compilación en tiempo real de `ts-node`. En el segundo 7, una vez compilado el código, procesó las **1,994 notificaciones restantes en un solo segundo**.

#### B. Consulta HTTP (Artillery)
Simula **765 sesiones de usuario** que ejecutan **3,060 peticiones HTTP** concurrentes (consultar historial, registrar tokens y marcar como leídas).
```
http.codes.200: ................................................................ 1530
http.codes.201: ................................................................ 1530
http.requests: ................................................................. 3060
http.response_time:
  min: 2 ms
  max: 34 ms
  mean: 5.9 ms
  median: 5 ms
  p95: 12.1 ms
  p99: 16 ms
vusers.failed: 0
```
- **Análisis**: 0% de errores registrados. El tiempo de respuesta medio fue de **5.9 ms**, y el 99% de las peticiones completaron el circuito en **menos de 16 ms** con picos de 40 req/seg.

---

### 2. Perfil de Estrés (Stress Test)

Simula picos extremos de tráfico y ráfagas masivas (como eventos CyberMonday o notificaciones globales de stock).

#### A. Ingestión Asincrónica (RabbitMQ)
Se inyectaron **10,000 mensajes** en la cola en **0.17 segundos** (tasa de envío de **60,606 msg/seg**).
```
Consumed: 0 / 10000 messages (Elapsed: 1s, Current rate: 0 msg/sec)
...
Consumed: 18 / 10000 messages (Elapsed: 20s, Current rate: 0 msg/sec)
Consumed: 1489 / 10000 messages (Elapsed: 21s, Current rate: 1471 msg/sec)
Consumed: 5285 / 10000 messages (Elapsed: 22s, Current rate: 3796 msg/sec)
Consumed: 9285 / 10000 messages (Elapsed: 23s, Current rate: 4000 msg/sec)
Consumed: 10000 / 10000 messages (Elapsed: 24s, Current rate: 715 msg/sec)
All messages consumed and processed!
```
- **Análisis**: Al haber mayor volumen de importación inicial, la compilación de TypeScript bloquea el event-loop durante 20 segundos. Al segundo 21, el microservicio se estabiliza y procesa las **9,982 notificaciones restantes en solo 4 segundos**, alcanzando picos estables de **4,000 msg/seg**. Esto demuestra una excelente gestión de concurrencia asincrónica de NestJS (manejando más de **450 promesas en paralelo por segundo**).

#### B. Consulta HTTP (Artillery)
Simula **6,450 sesiones de usuario** concurrentes ejecutando **25,800 peticiones HTTP** (con rampas de hasta 120 nuevos usuarios por segundo).
```
http.codes.200: ................................................................ 12900
http.codes.201: ................................................................ 12900
http.requests: ................................................................. 25800
http.response_time:
  min: 1 ms
  max: 41 ms
  mean: 4.4 ms
  median: 4 ms
  p95: 10.1 ms
  p99: 16 ms
vusers.failed: 0
```
- **Análisis**: A pesar de cuadruplicar el tráfico sostenido hasta picos de **386 req/seg**, la latencia promedio bajó a **4.4 ms** y el percentil $p99$ se mantuvo en **16 ms**, lo que ratifica la alta eficiencia de lecturas indexadas de MongoDB y el reciclaje de conexiones en el pool.

---

### 3. Advertencia de Rigor Técnico: Datos Sintéticos

> [!WARNING]
> **Limitaciones de las Pruebas en Local (Diferencias Críticas con Producción)**
> Los tiempos de respuesta observados (media de **~5 ms** y $p99$ de **16 ms**) son métricas obtenidas bajo un entorno controlado de desarrollo y **no deben interpretarse como el SLA de producción**. En el entorno real:
> *   **Latencia de Red Externa:** La latencia de loopback (`localhost`) es $< 0.1\text{ ms}$. Un cliente real en producción sobre redes 4G/5G/WiFi experimentará latencias de transporte de **50 ms a 300 ms** ajenas al microservicio.
> *   **Base de Datos Cloud:** En lugar de MongoDB local, las consultas a MongoDB Atlas viajan por la red de AWS/GCP, lo que añade latencias de red inter-servicios de **5 ms a 30 ms** por consulta.
> *   **Límites de CPU en la Nube:** En la nube gratuita/básica de Render, los recursos limitados encolarán las llamadas en el event-loop, elevando drásticamente el percentil $p99$ bajo alta concurrencia en comparación con la CPU local sin limitaciones.

---

### 4. Ejecución de las Pruebas

El ciclo de vida de las pruebas (inicialización de dependencias Docker, arranque de NestJS en segundo plano, ejecución de tests y posterior desmontaje/limpieza de contenedores) está completamente automatizado:

*   **Ejecutar Load Test (Carga moderada: 2,000 mensajes / 765 usuarios):**
    ```bash
    ./tests/load/run-load-test.sh
    ```
*   **Ejecutar Stress Test (Carga extrema: 10,000 mensajes / 6,450 usuarios):**
    ```bash
    ./tests/load/run-stress-test.sh
    ```
