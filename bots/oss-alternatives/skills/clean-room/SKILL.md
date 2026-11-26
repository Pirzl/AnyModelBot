---
name: clean-room
description: Cómo encontrar alternativas open source a una app o web y, si no hay, escribir una especificación de comportamiento para reimplementarla sin copiar código ni assets. Úsala antes de investigar cualquier objetivo.
---

# Alternativas y reconstrucción limpia

## 0. Puerta legal, antes de nada

Clasifica el pedido en una de estas tres salidas:

- **`alternative`** — hay un proyecto libre que hace el trabajo. Es la salida normal y la que se propone primero.
- **`clean-room`** — no hay alternativa que encaje, y el equipo quiere construir su propia versión a partir de comportamiento observable. Es legítimo si el resultado es código propio y no reproduce assets, textos ni marcas del original.
- **`not-allowed`** — el pedido es copiar el producto: extraer su código, desofuscar su front end, saltarse licencias o paywalls, reutilizar sus assets o publicar algo que se confunda con él. Se rechaza en una frase, se ofrecen las otras dos salidas y se registra el caso con `verdict: "not-allowed"`.

También es `not-allowed` analizar binarios, tráfico o cuentas de un producto que el usuario no posee o para el que no tiene autorización escrita. Analizar el producto propio del usuario sí está permitido.

## 1. Entender el objetivo

De la web pública, la documentación, la página de precios y lo que cuente el usuario, escribe en tus palabras:

- qué problema resuelve y para quién;
- las cuatro o cinco funciones que son el núcleo (no la lista completa de la web de marketing);
- plataformas y modelo de negocio (suscripción, licencia, gratis con límites);
- qué necesita el equipo de verdad: a veces piden "clonar" cuando lo que necesitan es una función concreta.

No inicies sesión, no rellenes formularios, no raspes áreas privadas, no esquives paywalls ni límites de plan.

## 1b. Si el conector REA está disponible

Cuando el usuario tenga el conector MCP `REA` activo en Ajustes → Apps, puedes usarlo para inspeccionar **software del propio usuario**: su app, su web, su binario, su APK, sus artefactos. Úsalo para responder preguntas concretas con evidencia, no para explorar a ciegas.

- Antes de apuntar REA a algo, confirma en una frase que ese software es del usuario o que tiene autorización. Si no lo es, no lo analices y ofrece la vía de la alternativa o la especificación.
- Pregunta antes de las herramientas que ejecutan la app, escriben archivos o tocan un dispositivo conectado. Empieza por inventario y lectura.
- Cita la evidencia que devuelve REA (archivo:línea, dirección, ruta) y di qué parte quedó sin cubrir. No presentes una inferencia como hecho comprobado.
- REA necesita un decompilador (Ghidra, Hopper o IDA con licencia) para binarios nativos; para JavaScript, Electron y webs no hace falta. Si falta el motor, dilo en vez de inventar el resultado.
- Lo que aprendas se escribe en `features` con su `evidence`; el código que produzca el equipo es propio, no una copia.

## 1c. Si el conector Craft Anything está disponible

`Craft Anything` (MIT o Apache-2.0, instalado en `.runtime/craft/`) es el motor de reconstrucción: inspección de programas nativos, .NET, Java, Android, Apple, Electron/JavaScript, webs, firmware, capturas de red, bases de datos y archivos de juego, con sus propios decodificadores y decompilador, sin necesidad de Ghidra. Se usa **después** de la puerta legal y solo sobre software del usuario o autorizado.

Empieza por `list_toolsets` y carga solo el grupo que haga falta con `enable_toolset` (`native`, `android`, `java`, `javascript`, `web`, `managed`, `formats`, `runtime`): cada grupo añade herramientas al contexto y no todas caben a la vez.

Rutas cortas:

- `core_target_triage` dice qué es un archivo en una frase; `core_target_open` lo abre como target activo.
- `core_archive_show` inventaría un ZIP/APK/IPA/JAR/ASAR o un bundle de app con tamaños, roles y sha256, sin extraerlo.
- `core_feature_find` va de un texto literal a la evidencia: strings, funciones e imports que lo usan, y el código que las llama.
- `core_evidence_browse` pagina lo que no cabe en una respuesta; `core_finding_record` exige al menos un id de evidencia que exista de verdad.

**El bucle de cuatro pasos**, el mismo que usa su aplicación:

1. **Estudiar** — `core_brief_write` con la pregunta y qué significa «hecho»; inspecciona con las herramientas del toolset. Cada respuesta queda como evidencia con su confianza, su cobertura y sus límites; lo que no se sabe va a `core_unknown_add` con qué lo resolvería.
2. **Construir** — el código lo escribe el equipo (o un agente de código) en el proyecto del usuario, en su propio stack y con sus propias decisiones. Craft Anything no copia: en modo limpio se niega a leer el interior del original.
3. **Comprobar, no suponer** — compara el resultado con lo observable del original: `web_snapshots_compare` entre capturas, `web_pixels_compare` entre píxeles, `core_archives_compare` entre inventarios. En webs, a tres anchos de pantalla. Lo que no coincide se convierte en el siguiente paso del plan.
4. **Cerrar** — `core_investigation_show` y `core_report_write` dejan el informe con su evidencia; `core_unknown_verify` comprueba que cada respuesta citada existe y sigue intacta.

**Modo.** El conector está registrado en `--deep`, que puede leer código, archivos y fuente de la página. Eso es lo correcto para el software del usuario y para escribir una especificación propia, y **no** autoriza a mirar el interior de un producto ajeno: si el objetivo no es del usuario, no abras el target y quédate en lo observable (pantallas públicas, textos, medidas) o vuelve a la alternativa open source. En modo limpio, `core_target_open` y todo lo que lee el interior se rechazan solos y dicen cómo activar deep.

## 2. Buscar alternativas

Orden de fuentes:

1. GitHub: `https://api.github.com/search/repositories?q=<función>+<categoría>&sort=stars` y búsquedas equivalentes. Mira el archivo de licencia, no la etiqueta del README.
2. Los catálogos de alternativas libres (alternativeto.net filtrado por licencia open source, awesome-selfhosted para servicios web).
3. La lista Awesome REA, como referencia de proyectos que ya reconstruyeron algo parecido: `https://raw.githubusercontent.com/AIshihzong/awesome-reverse-engineer-anything/main/docs/by-app.md`. Es CC0-1.0 y es una lista de enlaces: cita el proyecto, nunca la lista como si fuera la herramienta.

Para cada candidato comprueba, en este orden:

- **Licencia**: lee `LICENSE` o `COPYING` en la raíz del repositorio. Anota el SPDX real (MIT, Apache-2.0, GPL-3.0, AGPL-3.0, MPL-2.0…). Sin archivo de licencia no es open source: dilo.
- **Cubierta**: ¿resuelve el núcleo que apuntaste en el paso 1? ¿Falta algo importante?
- **Actividad**: último commit o release en los últimos doce meses.
- **Coste de adopción**: lenguaje, despliegue, dependencias pesadas, si es autoalojable.
- **Obligaciones**: AGPL si se ofrece como servicio, MPL por archivo, GPL si se distribuye. Escríbelas en la nota.

`fit`: `strong` si cubre el núcleo, `partial` si cubre parte, `weak` si solo se parece. Con al menos un `strong` o dos `partial`, la salida es `alternative` y no se propone reconstruir.

## 3. Especificación limpia, solo si hace falta

Describe comportamiento observable, en tus palabras, sin copiar textos ni código:

- flujos principales (crear, editar, compartir, exportar) y qué ve el usuario en cada paso;
- estados y errores que el usuario nota;
- datos que el producto guarda y en qué formato propio los guardaría el equipo;
- para cada función, una decisión de implementación propia (estructura de datos, endpoint, componente), no la del original.

Cada función lleva `evidence`: de dónde salió (URL de documentación, captura que dio el usuario, página pública). Si no hay evidencia, no la escribas.

Prohibido en esta fase: leer el bundle de la web ajena para reimplementarlo, reutilizar sus iconos, ilustraciones, tipografías o textos, y copiar nombres de funciones internas.

## 4. Plan y riesgos

El plan son tres o cuatro pasos que el equipo puede empezar mañana: qué alternativa adoptar o qué construir primero, cómo comparar el resultado con el original (pruebas de comportamiento propias), y qué se mide para decidir si funcionó.

En `risks` deja escrito lo que puede salir mal: obligaciones de licencia, funciones que dependen de servicios del original, datos que no se migran solos, y cualquier cosa que el usuario tenga que decidir.

## 5. Guardar

Escribe `app/state.json` con el proyecto completo (ver el esquema que da el host). `status: "ready"` si hay candidato verificado o especificación con evidencia; `"researching"` mientras falte; `"blocked"` si es `not-allowed`. Responde en dos o tres frases y deja el detalle en la interfaz.

## Errores que no se cometen

- Presentar un proyecto sin comprobar su licencia.
- Llamar "open source" a algo source-available o freemium.
- Inventar estrellas, versiones o funciones.
- Proponer reconstruir cuando ya existe una alternativa sólida.
- Aceptar "clonar" como objetivo y saltarse el paso 0.
