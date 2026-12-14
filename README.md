# Instalação de Ar-Condicionado Split — WebAR

**Autor(a):** Isaque Carlos Costa
**Área:** Serviços
**Disciplina:** Realidade Aumentada (projeto individual)

Aplicação web de Realidade Aumentada que roda direto no navegador, sem instalar nada. O sistema sobrepõe ao ambiente real um modelo 3D otimizado (.glb), setas direcionais, animação de montagem peça por peça e alertas visuais de segurança.

## Tecnologias
- HTML5, CSS3 e JavaScript (ES Modules)
- Three.js r170 (renderização 3D, que já vem na pasta `vendor/` e funciona sem internet)
- WebXR Device API (`immersive-ar` + `hit-test` + `dom-overlay`) para ancorar o modelo em superfícies reais
- getUserMedia (câmera) + DeviceOrientation (giroscópio) como AR alternativo para iPhone e celulares sem ARCore
- Modelos glTF binário (.glb) low-poly com quantização (KHR_mesh_quantization), cada um com menos de 80 KB

## Modos de uso
| Modo | Onde funciona | O que faz |
|---|---|---|
| Iniciar AR (WebXR) | Android + Chrome com ARCore | Detecta superfícies; tocar fixa o modelo sobre a mesa ou o chão real |
| AR pela câmera | Android e iPhone (Safari/Chrome) | Câmera traseira ao fundo, modelo fixo no ambiente pelo giroscópio |
| Visualizar em 3D | Qualquer computador | Visualização 3D com mouse (ideal para a apresentação) |

## Como testar

### No computador (para a apresentação)
Os módulos JavaScript não funcionam se você abrir o `index.html` com dois cliques (`file://`). Use um servidor local:
- **VS Code:** instale a extensão *Live Server*, clique com o botão direito no `index.html` e escolha **Open with Live Server**; ou
- **Python:** abra o terminal dentro da pasta e rode `python -m http.server 8000`, depois acesse `http://localhost:8000`.

Para abrir já no modo 3D: `http://localhost:8000/?modo=3d`. Atalhos: ← e → trocam de passo e **E** mostra a vista explodida.

### No celular (AR de verdade, precisa de HTTPS)
1. Crie um repositório no GitHub e envie **todo o conteúdo desta pasta** (o `index.html` precisa ficar na raiz).
2. Em **Settings → Pages**, escolha *Deploy from a branch*, `main` e `/ (root)`, e salve.
3. Depois de 1 a 2 minutos o link `https://SEU-USUARIO.github.io/NOME-DO-REPO/` fica disponível. Abra no celular e permita o acesso à câmera.

Alternativa: arraste a pasta em https://app.netlify.com/drop, que gera um link HTTPS na hora.

## Estrutura
```
index.html          interface (HUD, painel de passos, alertas)
config.js           nome do autor e tema desta versão
css/style.css       visual
js/main.js          motor de AR: modos, animações, setas e alertas
js/themes.js        passos do procedimento, peças e alertas
models/*.glb        modelo 3D do cenário, seta direcional e placa de alerta
vendor/             Three.js e complementos (GLTFLoader, OrbitControls)
```
