// Rua suburbana 3D — quarto cenario da Esteira (rua-3d-v2-visual).
// ladeira-v2: camera acima do plano inclinado, sola/sombra assentadas.
// modos-v1: modo Inclinada vira ladeira — chao, quarteiroes e transito
// sobem proporcional a inclinacao (y = distancia a frente x grade,
// grade visual exagerada 1,35x, teto 0,20) e o personagem inclina o
// corpo pra frente. Custo: mesma geometria, so posicoes que ja eram
// recalculadas por quadro; 60 fps/adaptativo intactos.
// v2 visual (pedido do Carlos, com teto de performance): IBL de por
// do sol em canvas, carroceria com verniz/cromo, folhas recortadas
// por mapa alfa com sombra alfa, emissivos nas janelas/luzes, pista
// molhada via roughnessMap (sem reflexo planar), spray de pneu na
// GPU (160 pontos), raios de sol fake aditivos e sol HDR no shader
// do ceu com ACES. Sem pos-processamento/bloom/volumetria real:
// 60 fps, resolucao adaptativa e pausado sem render seguem iguais.
// Motor extraido do prototipo academia/modelo3d/corrida.html (rua com
// viradas aleatorias, transito coerente, personagens CC0 do Grab3D:
// Man Base Mesh + Female Athlete, licenca em ../modelo3d/assets/).
// Carregado sob demanda (dynamic import) so quando o cenario e
// escolhido; GLBs em ../modelo3d/assets/. Som ambiente procedural sem
// passada, ligado ao botao de som unificado da Esteira.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function iniciarRua3D(opcoes) {
  let precisaQuadro = true; // ver loop: pausado so redesenha se mudar
  // Qualidade x calor (Carlos: 30 fps ficou ruim). O render volta
  // pra 60 fps e quem controla o calor e a resolucao adaptativa:
  // comeca em pixelRatio ~1,5 e sobe/desce em degraus conforme o
  // FPS real medido no loop (ver adaptativo). Nao volta ao forno
  // original (2,0 fixo a 60 sem adaptativo): 2,0 so e alcancado se
  // o aparelho segurar ~60 fps estavel nos degraus anteriores.
  // Economia barata mantida: sem folhas caindo, borda pulsante so
  // em opacity, vidro sem backdrop-blur sobre o canvas e pausado =
  // zero render. Antialias ligado.
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  // Piso 1,25 (listras-personagem-v1): em 1,0 a textura do personagem
  // vira moire/listras no iPhone (relato do Carlos desde o ajuste
  // termico). O adaptativo continua descendo de 1,5 pra 1,25 se o fps
  // cair, mas nao despenca pra 1,0; custo so aparece no pior caso.
  const DEGRAUS_PIXEL_RATIO = [1.25, 1.5, 1.75, 2]
    .filter((d) => d <= Math.min(devicePixelRatio || 1, 2));
  if (!DEGRAUS_PIXEL_RATIO.length) DEGRAUS_PIXEL_RATIO.push(Math.min(devicePixelRatio || 1, 2));
  let degrauPixelRatio = DEGRAUS_PIXEL_RATIO.reduce(
    (melhor, d, i) => (d <= 1.5 ? i : melhor), 0);
  let pixelRatioAtual = DEGRAUS_PIXEL_RATIO[degrauPixelRatio];
  renderer.setPixelRatio(pixelRatioAtual);
  function mudarDegrauPixelRatio(delta) {
    const novo = Math.max(0, Math.min(DEGRAUS_PIXEL_RATIO.length - 1, degrauPixelRatio + delta));
    if (novo === degrauPixelRatio) return false;
    degrauPixelRatio = novo;
    pixelRatioAtual = DEGRAUS_PIXEL_RATIO[degrauPixelRatio];
    renderer.setPixelRatio(pixelRatioAtual);
    redimensionar();
    return true;
  }
  const palco = opcoes.container;
  const larguraPalco = () => Math.max(1, palco.clientWidth || innerWidth);
  const alturaPalco = () => Math.max(1, palco.clientHeight || innerHeight);
  renderer.setSize(larguraPalco(), alturaPalco());
  // Sombra dinamica de volta, mas barata: mapa 1024 (1/4 dos texels
  // do 2048 original), PCF comum e atualizacao em quadro sim, quadro
  // nao (ver loop) — sombra a 30 Hz nao se percebe correndo, e a
  // sombra de contato sob os pes continua todo quadro.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // PCF comum: bem mais leve que o Soft no iPhone
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  palco.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  { // Luz baseada em imagem: equiretangular 256x128 pintada em canvas
    // (ceu azul, horizonte quente, sol baixo, chao esverdeado) virando
    // environment via PMREM uma unica vez. Custo por quadro: zero alem
    // da amostragem que os materiais PBR ja faziam com o RoomEnvironment.
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; // referencia-v1: IBL mais detalhado, custo unico
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#2a5fa8'); grad.addColorStop(0.42, '#7fb0dd');
    grad.addColorStop(0.55, '#f7d9a8'); grad.addColorStop(0.62, '#e8b57e');
    grad.addColorStop(0.68, '#7d8f57'); grad.addColorStop(1, '#4c5c38');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
    // faixas finas de nuvem no horizonte: detalhe barato no reflexo
    for (let i = 0; i < 46; i++) {
      const y = 58 + Math.random() * 62, w = 34 + Math.random() * 110;
      g.fillStyle = 'rgba(255,246,230,' + (0.05 + Math.random() * 0.13) + ')';
      g.beginPath(); g.ellipse(Math.random() * 512, y, w, 3 + Math.random() * 6, 0, 0, 7); g.fill();
    }
    const solGrad = g.createRadialGradient(356, 124, 2, 356, 124, 84);
    solGrad.addColorStop(0, 'rgba(255,252,235,1)');
    solGrad.addColorStop(0.18, 'rgba(255,220,150,.95)');
    solGrad.addColorStop(1, 'rgba(255,180,90,0)');
    g.fillStyle = solGrad; g.fillRect(240, 16, 232, 216);
    const texCeu = new THREE.CanvasTexture(c);
    texCeu.mapping = THREE.EquirectangularReflectionMapping;
    texCeu.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(texCeu).texture;
    texCeu.dispose(); pmrem.dispose();
  }
  scene.fog = new THREE.Fog(0xe9e7d2, 55, 145); // névoa quente de fim de tarde
  const camera = new THREE.PerspectiveCamera(62, larguraPalco() / alturaPalco(), 0.1, 260);
  function ajustarFov() { camera.fov = larguraPalco() < alturaPalco() ? 62 : 50; camera.updateProjectionMatrix(); }
  ajustarFov();

  // céu com gradiente
  const ceu = new THREE.Mesh(new THREE.SphereGeometry(160, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { topo: { value: new THREE.Color(0x2a6fd6) }, base: { value: new THREE.Color(0xfdeeda) },
      solDir: { value: new THREE.Vector3(0.55, 0.48, 0.68).normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 topo; uniform vec3 base; uniform vec3 solDir; varying vec3 vP;' +
      'void main(){ vec3 d = normalize(vP); float h = clamp(d.y * 1.55 + 0.22, 0.0, 1.0);' +
      ' vec3 cor = mix(base, topo, pow(h, 0.82)); float s = max(dot(d, solDir), 0.0);' +
      ' float nuvem = smoothstep(0.72, 0.96, sin(d.x * 22.0 + d.y * 34.0) * 0.5 + sin(d.z * 17.0 - d.y * 21.0) * 0.5);' +
      ' cor = mix(cor, vec3(1.0, 0.97, 0.92), nuvem * smoothstep(0.02, 0.28, d.y) * 0.16);' +
      ' cor += vec3(1.0, 0.88, 0.62) * (pow(s, 600.0) * 2.6 + pow(s, 90.0) * 0.55 + pow(s, 10.0) * 0.20);' +
      ' gl_FragColor = vec4(cor, 1.0); }'
  }));
  scene.add(ceu);

  scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x8a9a5f, 1.18)); // céu azul + chão quente
  const preenchimento = new THREE.DirectionalLight(0xbfe0ff, 0.32);
  preenchimento.position.set(-12, 9, 14); scene.add(preenchimento);
  const sol = new THREE.DirectionalLight(0xffdfae, 3.0);
  sol.position.set(24, 13, -14); // sol baixo de fim de tarde: sombras longas e quentes
  sol.castShadow = true; // mapa 1024 atualizado em quadro sim, quadro nao (ver loop)
  sol.shadow.mapSize.set(1024, 1024); // 1/4 dos texels do 2048; sombra de fim de tarde continua legivel
  sol.shadow.camera.left = -19; sol.shadow.camera.right = 19;
  sol.shadow.camera.top = 20; sol.shadow.camera.bottom = -12;
  sol.shadow.camera.near = 2; sol.shadow.camera.far = 70;
  sol.shadow.radius = 3.2;
  sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.025;
  scene.add(sol);
  { // halo do sol baixo, somando com o disco do shader do céu
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,244,205,.95)');
    grad.addColorStop(0.25, 'rgba(255,214,140,.45)');
    grad.addColorStop(1, 'rgba(255,190,110,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const brilho = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    brilho.position.set(72, 34, -105);
    // giro-suave-v1: halo menor (62 -> 40). Sprite aditivo gigante e
    // fill-rate puro: ao girar a camera pro lado do sol ele cobria a
    // tela inteira e o iPhone engasgava so nesse sentido. O disco do
    // shader do ceu continua dando o brilho do sol.
    brilho.scale.setScalar(40);
    scene.add(brilho);
  }

  const mat = (cor, rough = 0.9) => new THREE.MeshStandardMaterial({ color: cor, roughness: rough });
  function mesh(geo, material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  // ---------- rua suburbana original, clima GTA ----------
  // Texturas procedurais em canvas: asfalto, concreto e tijolo. Nada de
  // assets de jogo; casas, carros e vegetação são primitivas mescladas por
  // material em cada quarteirão, pra manter poucos draw calls no iPhone.
  const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy()); // de volta a 8: asfalto/grama de raspao nitidos
  // Texturas dos GLBs nascem com anisotropia 1 (borradas de raspao);
  // sobe pra mesma ANISO das procedurais. Custo baixo, ganho visivel
  // na roupa/pele quando a camera olha de lado.
  function aplicarAnisotropia(material) {
    for (const chave of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
      const tex = material && material[chave];
      if (tex) { tex.anisotropy = ANISO; tex.needsUpdate = true; }
    }
  }
  // Personagem sem listras (listras-personagem-v1): a trama fina da
  // textura (tecido/pele em atlas 1024) em pixelRatio baixo gera
  // moire no iPhone. Anisotropia moderada so nele (area pequena da
  // tela, custo baixo) + mip bias no shader (prepararMaterialPele)
  // + normal mais suave: ataca o aliasing sem subir a resolucao
  // da cena inteira nem esquentar.
  const ANISO_PERSONAGEM = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  function aplicarTexturaPersonagem(material, qual) {
    for (const chave of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
      const tex = material && material[chave];
      if (tex) {
        tex.anisotropy = ANISO_PERSONAGEM;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.needsUpdate = true;
      }
    }
    // listras v4 (render, nao textura): tres limpezas de textura nao
    // seguraram no iPhone dele. O salpicado sao risquinhos claros de
    // costura do atlas + glint especular nas dobras. Homem sem normal
    // map e sem reflexo de ambiente, roughness 1: nada pra cintilar.
    // A roupa dele e achatada no shader (prepararMaterialPele).
    // Mulher intacta (normal 0,9, env 0,35): ela ja estava limpa.
    if (qual === 'homem') {
      material.normalMap = null;
      material.envMapIntensity = 0;
      material.roughness = 1;
    } else {
      if (material.normalScale) material.normalScale.set(0.9, 0.9);
      material.roughness = 0.88;
      material.envMapIntensity = 0.35;
    }
    material.roughnessMap = null; material.metalnessMap = null;
    material.metalness = 0;
  }
  function texturaCanvas(largura, altura, desenhar, repX, repY) {
    const c = document.createElement('canvas'); c.width = largura; c.height = altura;
    desenhar(c.getContext('2d'), largura, altura);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repX, repY); t.anisotropy = ANISO;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function ruido(g, w, h, quantidade, cores, tamanho = 2) {
    for (let i = 0; i < quantidade; i++) {
      g.fillStyle = cores[i % cores.length];
      g.fillRect(Math.random() * w, Math.random() * h,
        1 + Math.random() * tamanho, 1 + Math.random() * tamanho);
    }
  }
  const texAsfalto = texturaCanvas(1024, 1024, (g, w, h) => { // referencia-v1: detalhe fino de agregado
    g.fillStyle = '#34383d'; g.fillRect(0, 0, w, h);
    ruido(g, w, h, 52000, ['rgba(255,255,255,.10)', 'rgba(0,0,0,.20)', 'rgba(150,160,170,.13)'], 2.4);
    // remendos e rachaduras discretos
    g.fillStyle = 'rgba(18,20,23,.13)';
    g.fillRect(84, 636, 300, 144); g.fillRect(700, 184, 192, 108);
    g.strokeStyle = 'rgba(12,13,15,.42)'; g.lineWidth = 3;
    for (const [x, y] of [[176, 140], [816, 720], [600, 420]]) {
      g.beginPath(); g.moveTo(x, y);
      g.lineTo(x + 48, y + 76); g.lineTo(x + 24, y + 152); g.lineTo(x + 84, y + 236); g.stroke();
    }
    // pedrinhas claras, desgaste nas trilhas dos pneus e remendo de piche
    ruido(g, w, h, 9000, ['rgba(210,215,220,.28)', 'rgba(120,128,136,.30)'], 1.4);
    g.fillStyle = 'rgba(255,255,255,.045)';
    g.fillRect(192, 0, 148, h); g.fillRect(w - 340, 0, 148, h);
    g.strokeStyle = 'rgba(10,11,13,.55)'; g.lineWidth = 16;
    g.beginPath(); g.moveTo(60, 940); g.bezierCurveTo(360, 840, 640, 1000, 1000, 880); g.stroke();
    // linhas de bordo junto ao meio-fio, limite branco das faixas de
    // estacionamento (x = +-2,0 m -> px 121/391) e faixa central amarela
    g.fillStyle = 'rgba(238,240,235,.88)';
    g.fillRect(16, 0, 11, h); g.fillRect(w - 27, 0, 11, h);
    g.fillRect(236, 0, 11, h); g.fillRect(776, 0, 11, h);
    g.fillStyle = '#e8b93e';
    g.fillRect(w / 2 - 26, 44, 14, 356); g.fillRect(w / 2 + 12, 44, 14, 356);
    g.fillRect(w / 2 - 26, 660, 14, 300); g.fillRect(w / 2 + 12, 660, 14, 300);
    // desgaste sobre a pintura: a faixa nao parece adesivo novo
    ruido(g, w, h, 5200, ['rgba(40,42,46,.20)', 'rgba(255,255,255,.08)'], 2);
  }, 1, 1);

  const texConcreto = texturaCanvas(512, 512, (g, w, h) => {
    g.fillStyle = '#b8b4aa'; g.fillRect(0, 0, w, h);
    ruido(g, w, h, 15000, ['rgba(255,255,255,.13)', 'rgba(70,68,60,.16)', 'rgba(130,128,118,.18)'], 2);
    for (let i = 0; i < 18; i++) { // manchas de umidade e sujeira
      const x = Math.random() * w, y = Math.random() * h, r = 18 + Math.random() * 46;
      const grad = g.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, 'rgba(88,86,76,.20)'); grad.addColorStop(1, 'rgba(88,86,76,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(72,70,64,.72)'; g.lineWidth = 4;
    g.strokeRect(1, 1, w - 2, h - 2);
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  }, 1, 1);
  const texTijolo = texturaCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#c9bda9'; g.fillRect(0, 0, w, h); // argamassa clara
    const cores = ['#9c4f38', '#a85a3e', '#8f4632', '#b06444'];
    for (let y = 0, linha = 0; y < h; y += 32, linha++) {
      for (let x = linha % 2 ? -32 : 0; x < w; x += 64) {
        g.fillStyle = cores[(linha * 3 + Math.max(0, x / 64)) % cores.length];
        g.fillRect(x + 3, y + 3, 58, 26);
      }
    }
    ruido(g, w, h, 1800, ['rgba(255,220,190,.10)', 'rgba(40,20,12,.14)'], 2);
  }, 4, 1);
  const texGrama = texturaCanvas(512, 512, (g, w, h) => {
    g.fillStyle = '#5d9b45'; g.fillRect(0, 0, w, h);
    ruido(g, w, h, 24000, ['rgba(35,95,35,.30)', 'rgba(145,205,90,.24)', 'rgba(80,140,55,.28)'], 2.5);
    g.lineWidth = 1.4; // lâminas de grama
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      g.strokeStyle = ['rgba(30,90,32,.5)', 'rgba(150,215,95,.45)', 'rgba(95,160,60,.5)'][i % 3];
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() * 6 - 3), y - 5 - Math.random() * 9); g.stroke();
    }
  }, 1, 1);

  const texTelha = texturaCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#7e4232'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) for (let x = -16; x < w; x += 32) {
      const grad = g.createLinearGradient(x, y, x + 32, y);
      grad.addColorStop(0, '#5f2f22'); grad.addColorStop(0.5, '#a35a40'); grad.addColorStop(1, '#63352a');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x + 16, y + 34, 17, Math.PI, 0); g.fill();
    }
    g.fillStyle = 'rgba(40,18,12,.35)';
    for (let y = 30; y < h; y += 32) g.fillRect(0, y, w, 3);
    ruido(g, w, h, 1500, ['rgba(255,210,180,.10)', 'rgba(30,14,10,.16)'], 2);
  }, 5, 5);
  const texCasca = texturaCanvas(128, 256, (g, w, h) => {
    g.fillStyle = '#6a4a33'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * w;
      g.strokeStyle = ['rgba(40,24,14,.55)', 'rgba(150,110,76,.5)', 'rgba(90,60,38,.6)'][i % 3];
      g.lineWidth = 1 + Math.random() * 3;
      g.beginPath(); g.moveTo(x, -6);
      g.bezierCurveTo(x + 6, h * 0.33, x - 6, h * 0.66, x + 3, h + 6); g.stroke();
    }
  }, 2, 2);
  function texturaTexto(texto, fundo, cor, w = 256, h = 64, fonte = 34) {
    const t = texturaCanvas(w, h, (g) => {
      g.fillStyle = fundo; g.fillRect(0, 0, w, h);
      g.strokeStyle = cor; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = cor; g.font = '800 ' + fonte + 'px Arial';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(texto, w / 2, h / 2 + 2);
    }, 1, 1);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }
  // Mapa alfa das folhas: palmeira = folíolos recortados ao longo do
  // eixo; copa = cacho de folhas. alphaTest (sem transparência) evita
  // ordenação e overdraw de blending; sombra usa depth material alfa.
  function texturaAlfaFolha(palmeira) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    const verdes = ['#2e7d3a', '#3f9e4d', '#57b75e', '#256b31', '#6fca6a'];
    if (palmeira) {
      g.strokeStyle = '#4a6b2f'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(4, 128); g.quadraticCurveTo(128, 118, 252, 132); g.stroke();
      for (let i = 0; i < 46; i++) {
        const u = i / 45, x = 10 + u * 238, y = 128 - Math.sin(u * Math.PI) * 9;
        const comp = 26 + Math.sin(u * Math.PI) * 92;
        for (const lado of [-1, 1]) {
          g.strokeStyle = verdes[i % verdes.length]; g.lineWidth = 5.5 - u * 2;
          g.beginPath(); g.moveTo(x, y);
          g.quadraticCurveTo(x + comp * 0.32, y + lado * comp * 0.72,
            x + comp * 0.55, y + lado * comp);
          g.stroke();
        }
      }
    } else {
      for (let i = 0; i < 420; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 112;
        const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.92;
        g.fillStyle = verdes[i % verdes.length];
        g.save(); g.translate(x, y); g.rotate(Math.random() * Math.PI);
        g.beginPath(); g.ellipse(0, 0, 13 + Math.random() * 9, 5 + Math.random() * 3.5, 0, 0, 7);
        g.fill(); g.restore();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = ANISO; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const texFolhaPalmeira = texturaAlfaFolha(true);
  const texCopaFolhas = texturaAlfaFolha(false);
  // gradiente macio pros raios de luz fake (aditivo, opacidade baixa)
  const texRaio = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const g = c.getContext('2d');
    const gradX = g.createLinearGradient(0, 0, 64, 0);
    gradX.addColorStop(0, 'rgba(255,214,140,0)');
    gradX.addColorStop(0.5, 'rgba(255,224,165,.85)');
    gradX.addColorStop(1, 'rgba(255,214,140,0)');
    g.fillStyle = gradX; g.fillRect(0, 0, 64, 256);
    const gradY = g.createLinearGradient(0, 0, 0, 256);
    gradY.addColorStop(0, 'rgba(0,0,0,0)'); gradY.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = gradY; g.fillRect(0, 0, 64, 256);
    return new THREE.CanvasTexture(c);
  })();
  const texPlaca = texturaTexto('RUA DAS PALMEIRAS', '#14663c', '#ffffff', 512, 72, 40);
  const texNumeros = ['96', '128', '142', '210', '37', '305'].map((n) =>
    texturaTexto(n, '#f4f1e8', '#26334d', 128, 80, 46));

  // ---------- rota com viradas aleatórias esquerda/direita ----------
  // A rua não é mais reta infinita: a linha de centro é definida pela
  // curvatura kappa(s) ao longo da distância percorrida. Trechos retos
  // alternam com curvas suaves (kappa em sino sin^2, sem tranco na
  // entrada/saída), sinal sorteado a cada curva — nunca três seguidas
  // pro mesmo lado. Raio mínimo ~55 m: virada confortável de corrida,
  // ângulo total de 18° a 33° por curva. Tudo (fitas do chão,
  // quarteirões, trânsito, câmera) é posicionado a partir da linha de
  // centro no referencial do personagem: ele fica na origem, na faixa
  // dele (x = -1,0), e a rua dobra à frente e atrás.
  let distanciaPercorrida = 0;
  const trechosRota = [];
  let cursorRota = -80, ultimoSinal = 0, mesmoLadoSeguidos = 0, proximaCurva = true;
  function gerarTrechosRota(ate) {
    while (cursorRota < ate) {
      if (proximaCurva && cursorRota >= 50) {
        const comprimento = 52 + Math.random() * 30;      // 52–82 m de arco
        // 18°–33° no total, com teto pra raio mínimo nunca abaixo de 55 m
        const angulo = Math.min(0.32 + Math.random() * 0.26, comprimento / 110);
        let sinal = Math.random() < 0.5 ? -1 : 1;         // esquerda ou direita
        if (sinal === ultimoSinal && mesmoLadoSeguidos >= 2) sinal = -sinal;
        mesmoLadoSeguidos = sinal === ultimoSinal ? mesmoLadoSeguidos + 1 : 1;
        ultimoSinal = sinal;
        trechosRota.push({ inicio: cursorRota, fim: cursorRota + comprimento,
          curva: true, sinal, kmax: 2 * angulo / comprimento });
        cursorRota += comprimento;
        proximaCurva = false;
      } else {
        const comprimento = cursorRota < 50 ? 50 - cursorRota : 32 + Math.random() * 36;
        trechosRota.push({ inicio: cursorRota, fim: cursorRota + comprimento, curva: false });
        cursorRota += comprimento;
        proximaCurva = true;
      }
    }
    while (trechosRota.length > 2 && trechosRota[1].fim < distanciaPercorrida - 90)
      trechosRota.shift();
  }
  function curvaturaEm(sAbs) {
    for (const t of trechosRota) {
      if (sAbs < t.inicio) return 0;
      if (sAbs <= t.fim) {
        if (!t.curva) return 0;
        const u = (sAbs - t.inicio) / (t.fim - t.inicio);
        const sino = Math.sin(Math.PI * u);
        return t.sinal * t.kmax * sino * sino;
      }
    }
    return 0;
  }
  // amostras da linha de centro no referencial do personagem (s = 0 nele)
  const ROTA_S_MIN = -34, ROTA_S_MAX = 154, ROTA_PASSO = 2;
  const ROTA_N = Math.round((ROTA_S_MAX - ROTA_S_MIN) / ROTA_PASSO) + 1;
  const rotaX = new Float64Array(ROTA_N), rotaZ = new Float64Array(ROTA_N);
  const rotaTheta = new Float64Array(ROTA_N);
  let curvaturaAtual = 0;
  // modos-v1: inclinacao alvo/atual em % (0 = plano); grade visual
  let inclinacaoPctAlvo = 0, inclinacaoPctAtual = 0;
  const gradeVisual = () => Math.min(0.20, inclinacaoPctAtual / 100 * 1.35);
  function atualizarLinhaDeCentro() {
    gerarTrechosRota(distanciaPercorrida + 220);
    const i0 = Math.round((0 - ROTA_S_MIN) / ROTA_PASSO);
    rotaX[i0] = 0; rotaZ[i0] = 0; rotaTheta[i0] = 0;
    for (let i = i0; i < ROTA_N - 1; i++) {
      const sMid = ROTA_S_MIN + (i + 0.5) * ROTA_PASSO;
      rotaTheta[i + 1] = rotaTheta[i] +
        curvaturaEm(distanciaPercorrida + sMid) * ROTA_PASSO;
      const thMid = (rotaTheta[i] + rotaTheta[i + 1]) / 2;
      rotaX[i + 1] = rotaX[i] + Math.sin(thMid) * ROTA_PASSO;
      rotaZ[i + 1] = rotaZ[i] + Math.cos(thMid) * ROTA_PASSO;
    }
    for (let i = i0; i > 0; i--) {
      const sMid = ROTA_S_MIN + (i - 0.5) * ROTA_PASSO;
      rotaTheta[i - 1] = rotaTheta[i] -
        curvaturaEm(distanciaPercorrida + sMid) * ROTA_PASSO;
      const thMid = (rotaTheta[i] + rotaTheta[i - 1]) / 2;
      rotaX[i - 1] = rotaX[i] - Math.sin(thMid) * ROTA_PASSO;
      rotaZ[i - 1] = rotaZ[i] - Math.cos(thMid) * ROTA_PASSO;
    }
    curvaturaAtual = curvaturaEm(distanciaPercorrida);
  }
  // ponto da rua a s metros do personagem, deslocado lateralmente de a
  // (a = -1 é a faixa dele; a = +1 a contramão; |a| >= 2,01 estacionado)
  function pontoRota(s, a = 0) {
    const f = THREE.MathUtils.clamp((s - ROTA_S_MIN) / ROTA_PASSO, 0, ROTA_N - 1.001);
    const i = Math.floor(f), u = f - i;
    const x = rotaX[i] + (rotaX[i + 1] - rotaX[i]) * u;
    const z = rotaZ[i] + (rotaZ[i + 1] - rotaZ[i]) * u;
    const theta = rotaTheta[i] + (rotaTheta[i + 1] - rotaTheta[i]) * u;
    return { x: x + a * Math.cos(theta), z: z - a * Math.sin(theta), theta };
  }

  // Fitas do chão seguindo a linha de centro: asfalto com as faixas
  // pintadas na textura, calçadas com meio-fio e gramado dos lotes.
  // UV v anda com a distância percorrida (offset da textura), então a
  // pintura fica fixa no mundo enquanto a rua dobra.
  const fitas = [];
  function criarFita(perfil, material, repeteV, textura) {
    const linhas = ROTA_N, colunas = perfil.length;
    const posicoes = new Float32Array(linhas * colunas * 3);
    const uvs = new Float32Array(linhas * colunas * 2);
    const indices = [];
    for (let i = 0; i < linhas; i++) {
      const s = ROTA_S_MIN + i * ROTA_PASSO;
      for (let j = 0; j < colunas; j++) {
        uvs[(i * colunas + j) * 2] = perfil[j].u;
        uvs[(i * colunas + j) * 2 + 1] = s / repeteV;
      }
      if (i < linhas - 1) for (let j = 0; j < colunas - 1; j++) {
        const a = i * colunas + j, b = a + colunas;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posicoes, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const m = new THREE.Mesh(geo, material);
    m.receiveShadow = true; m.frustumCulled = false;
    scene.add(m);
    fitas.push({ geo, perfil, repeteV, textura });
    return m;
  }
  criarFita(
    [{ a: -3.8, y: 0, u: 0 }, { a: 3.8, y: 0, u: 1 }],
    new THREE.MeshStandardMaterial({ map: texAsfalto, roughnessMap: texAsfalto, bumpMap: texAsfalto, bumpScale: .6, roughness: 1.45, metalness: 0.0, envMapIntensity: 1.15 }),
    6, texAsfalto);
  const texConcretoCalcada = texConcreto.clone();
  texConcretoCalcada.needsUpdate = true;
  for (const lado of [-1, 1]) {
    // perfil sempre com a crescente, senão a normal da fita vira pra baixo
    const calcada = [{ a: lado * 3.76, y: 0, u: 0 }, { a: lado * 3.88, y: 0.16, u: 0.08 },
       { a: lado * 6.18, y: 0.16, u: 1.6 }, { a: lado * 6.3, y: 0, u: 1.68 }];
    const grama = [{ a: lado * 6.18, y: -0.015, u: 0 }, { a: lado * 12, y: -0.015, u: 2.8 },
       { a: lado * 20, y: -0.015, u: 6.6 }, { a: lado * 31, y: -0.015, u: 11.8 }];
    if (lado < 0) { calcada.reverse(); grama.reverse(); }
    criarFita(calcada,
      new THREE.MeshStandardMaterial({ map: texConcretoCalcada, roughnessMap: texConcretoCalcada, bumpMap: texConcretoCalcada, bumpScale: .35, roughness: 1.25, envMapIntensity: 0.55 }),
      3, texConcretoCalcada);
    criarFita(grama,
      new THREE.MeshStandardMaterial({ map: texGrama, bumpMap: texGrama, bumpScale: .45, roughness: 1 }),
      3, texGrama);
  }
  function atualizarFitas() {
    for (const fita of fitas) {
      const pos = fita.geo.attributes.position;
      const colunas = fita.perfil.length;
      for (let i = 0; i < ROTA_N; i++) {
        const cos = Math.cos(rotaTheta[i]), sin = Math.sin(rotaTheta[i]);
        for (let j = 0; j < colunas; j++) {
          const p = fita.perfil[j], k = (i * colunas + j) * 3;
          pos.array[k] = rotaX[i] + p.a * cos;
          pos.array[k + 1] = p.y + (ROTA_S_MIN + i * ROTA_PASSO) * gradeVisual();
          pos.array[k + 2] = rotaZ[i] - p.a * sin;
        }
      }
      pos.needsUpdate = true;
      fita.geo.computeVertexNormals();
      fita.textura.offset.y = (distanciaPercorrida / fita.repeteV) % 1;
    }
  }

  // morros gramados fechando o fundo, acompanhando a direção da rua
  const grupoMorros = new THREE.Group();
  for (const [x, z, sx, sy] of [[-38, -10, 58, 17], [34, -2, 66, 21], [0, 17, 82, 25]]) {
    const morro = mesh(new THREE.SphereGeometry(1, 24, 14), mat(0x6fa653, 1), x, -2.5, z);
    morro.scale.set(sx, sy, 24); morro.castShadow = false; grupoMorros.add(morro);
  }
  scene.add(grupoMorros);

  // ---------- quarteirões reciclados ----------
  const passantes = [];
  const BLOCO = 14, BLOCOS = 9, CICLO = BLOCO * BLOCOS;
  const MATS = {
    tronco: new THREE.MeshStandardMaterial({ map: texCasca, roughness: 1 }), folha: mat(0x357f3e), folha2: mat(0x55a84c), folha3: mat(0x215c2e), folhaClara: mat(0x6fbc5a),
    poste: mat(0x4a423a), metal: mat(0x39424e, 0.45),
    vidro: new THREE.MeshPhysicalMaterial({ color: 0x2c5a78, roughness: 0.06, metalness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 1.35 }),
    vidroCortina: new THREE.MeshStandardMaterial({ color: 0xd9e4e8, roughness: 0.35, metalness: 0.1 }),
    // janela acesa de fim de tarde: emissivo leve, sem luz de verdade
    vidroQuente: new THREE.MeshStandardMaterial({ color: 0xf2cf96, roughness: 0.25, metalness: 0.1, emissive: 0xffb85c, emissiveIntensity: 0.55 }),
    cromo: new THREE.MeshStandardMaterial({ color: 0xe8eef4, roughness: 0.1, metalness: 0.95, envMapIntensity: 1.4 }),
    lanterna: new THREE.MeshStandardMaterial({ color: 0xb02020, roughness: 0.3, emissive: 0x7d1010, emissiveIntensity: 0.7 }),
    folhaPalmeira: new THREE.MeshStandardMaterial({ map: texFolhaPalmeira, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9 }),
    copaFolhas: new THREE.MeshStandardMaterial({ map: texCopaFolhas, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95 }),
    raioSol: new THREE.MeshBasicMaterial({ map: texRaio, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    branco: mat(0xf4f1e8), porta: mat(0x5a3826),
    telha: new THREE.MeshStandardMaterial({ map: texTelha, roughness: 0.95 }),
    telha2: new THREE.MeshStandardMaterial({ map: texTelha, color: 0xb9a08e, roughness: 0.95 }),
    placa: new THREE.MeshStandardMaterial({ map: texPlaca, roughness: 0.6 }),
    numeros: texNumeros.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })),
    tijolo: new THREE.MeshStandardMaterial({ map: texTijolo, roughness: 1 }),
    concreto: new THREE.MeshStandardMaterial({ map: texConcreto, roughness: 1 }),
    cercaViva: mat(0x2e6b34), pneu: mat(0x17191c, 0.95), farol: new THREE.MeshStandardMaterial({ color: 0xfff0b8, roughness: 0.3, emissive: 0xffd98a, emissiveIntensity: 0.85 })
  };
  const CORES_CASA = [0xf2dfbd, 0xe8c8ae, 0xd9e4ec, 0xf4ead2, 0xe4d2bd, 0xd8e6cf];
  const CORES_CARRO = [0xb83a32, 0x315f9e, 0xd8d8d8, 0x2d2f33, 0x2e7d74, 0xd08a2d];
  // Carroceria PBR com camada de verniz: clearcoat so nos carros
  // (pouca area de tela); cache por cor pra nao multiplicar programas.
  const cachePintura = new Map();
  function pinturaCarro(cor) {
    if (!cachePintura.has(cor)) cachePintura.set(cor, new THREE.MeshPhysicalMaterial({
      color: cor, roughness: 0.34, metalness: 0.12,
      clearcoat: 0.75, clearcoatRoughness: 0.22, envMapIntensity: 1.1 }));
    return cachePintura.get(cor);
  }

  // Acumula geometrias transformadas por material e mescla no fim do bloco:
  // uma casa inteira vira poucos meshes, não dezenas de draw calls.
  function novoColetor() { return new Map(); }
  function por(coleta, material, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz));
    geo.applyMatrix4(m);
    if (!coleta.has(material)) coleta.set(material, []);
    coleta.get(material).push(geo);
  }
  const caixa = (coleta, material, w, h, d, x, y, z, ry = 0) =>
    por(coleta, material, new THREE.BoxGeometry(w, h, d), x, y, z, 0, ry, 0);
  const esfera = (coleta, material, r, x, y, z, sx = 1, sy = 1, sz = 1) =>
    por(coleta, material, new THREE.SphereGeometry(r, 14, 10), x, y, z, 0, 0, 0, sx, sy, sz);
  const cilindro = (coleta, material, r1, r2, h, x, y, z, rx = 0, rz = 0, seg = 10) =>
    por(coleta, material, new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, rx, 0, rz);

  function arvore(coleta, x, z, escala, variante) {
    cilindro(coleta, MATS.tronco, 0.13 * escala, 0.21 * escala, 2.6 * escala, x, 1.3 * escala, z, 0, variante * 0.035);
    // galhos saindo do tronco em direção às camadas da copa
    for (const [rz, rx, dx, dz] of [[0.62, 0.15, -0.55, 0.12], [-0.58, -0.2, 0.52, -0.18],
                                     [0.3, -0.55, 0.1, -0.5], [-0.25, 0.6, -0.08, 0.55]]) {
      cilindro(coleta, MATS.tronco, 0.045 * escala, 0.085 * escala, 1.55 * escala,
        x + dx * escala, 2.85 * escala, z + dz * escala, rx, rz * variante, 7);
    }
    // copa em camadas: base escura e larga, meio, topo claro — menos "bola verde"
    const copas = [
      [0, 3.0, 0, 1.55, 2], [-1.05, 2.8, 0.3, 1.0, 2], [1.05, 2.85, -0.25, 1.05, 2],
      [0.15, 2.7, 0.85, 0.9, 2], [-0.2, 2.75, -0.85, 0.9, 0],
      [-0.7, 3.45, -0.4, 1.0, 0], [0.75, 3.5, 0.45, 0.95, 0], [0, 3.55, -0.1, 1.15, 1],
      [-0.4, 4.05, 0.25, 0.8, 1], [0.45, 4.0, -0.35, 0.75, 1], [0.02, 4.35, 0.05, 0.62, 1]
    ];
    copas.forEach(([dx, dy, dz, r, tom]) => {
      esfera(coleta, [MATS.folha, MATS.folha2, MATS.folha3][tom],
        r * escala, x + dx * escala, dy * escala, z + dz * escala, 1, 0.82, 1);
    });
    // cartas de folhas recortadas cruzadas na copa: quebram a silhueta
    // de "bola verde" com 4 planos por arvore, mesclados no bloco.
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.PlaneGeometry(3.1 * escala, 2.5 * escala);
      geo.rotateY(i * Math.PI / 4 + variante * 0.35);
      por(coleta, MATS.copaFolhas, geo, x, 3.55 * escala, z);
    }
  }
  function palmeira(coleta, x, z) {
    cilindro(coleta, MATS.tronco, 0.1, 0.16, 4.4, x, 2.2, z, 0, 0.08);
    // folhas recortadas por mapa alfa: plano curvado pra baixo com
    // foliolos desenhados; 9 planos no lugar das esferas achatadas,
    // menos triangulos e silhueta de folha de verdade.
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      const geo = new THREE.PlaneGeometry(2.9, 1.15, 6, 1);
      const pos = geo.attributes.position;
      for (let v = 0; v < pos.count; v++) {
        const u = (pos.getX(v) + 1.45) / 2.9;
        pos.setY(v, pos.getY(v) * (1 - u * 0.35) - u * u * 0.62);
      }
      geo.translate(1.45, 0, 0);
      geo.rotateZ(0.16 - (i % 3) * 0.13);
      geo.rotateY(-a);
      geo.computeVertexNormals();
      por(coleta, MATS.folhaPalmeira, geo, x + 0.32, 4.62 - (i % 3) * 0.07, z);
    }
    esfera(coleta, MATS.tronco, 0.17, x + 0.32, 4.5, z); // cacho/coco no topo
  }
  // telhado de duas águas como prisma próprio (largura × altura × profundidade)
  function geoTelhado(largura, altura, profundidade) {
    const x = largura / 2, z = profundidade / 2;
    const v = [
      -x,0,-z,  x,0,-z,  0,altura,-z,
      -x,0, z,  x,0, z,  0,altura, z
    ];
    const idx = [0,2,1, 3,4,5, 0,3,5, 0,5,2, 1,2,5, 1,5,4, 0,1,4, 0,4,3];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    const uv = [];
    for (let i = 0; i < 6; i++) uv.push(v[i * 3] / largura + 0.5, v[i * 3 + 2] / profundidade + 0.5);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  function casa(coleta, lado, z, i) {
    const x = lado * 12.4;
    const frente = x - lado * 3.26; // fachada voltada pra rua
    const parede = mat(CORES_CASA[(i + (lado > 0 ? 3 : 0)) % CORES_CASA.length]);
    const altura = 3.15 + (i % 3) * 0.28;
    caixa(coleta, parede, 6.5, altura, 8.6, x, altura / 2, z);
    por(coleta, i % 2 ? MATS.telha : MATS.telha2,
      geoTelhado(7.5, 1.75, 9.4), x, altura - 0.03, z);
    // garagem + entrada de concreto até a calçada
    caixa(coleta, parede, 2.7, 2.45, 3.3, x - lado * 1.2, 1.22, z + 5.15);
    caixa(coleta, MATS.branco, 0.09, 1.9, 2.55, x - lado * 2.58, 1.02, z + 5.15);
    caixa(coleta, MATS.concreto, 4.8, 0.07, 2.9, lado * 8.35, 0.035, z + 5.15);
    // porta, janelas com moldura e venezianas
    caixa(coleta, MATS.porta, 0.1, 2.05, 0.95, frente, 1.05, z - 1.7);
    caixa(coleta, MATS.branco, 0.07, 2.18, 1.1, frente + lado * 0.015, 1.08, z - 1.7);
    [-3.35, 0.15, 2.55].forEach((dz, j) => {
      caixa(coleta, MATS.branco, 0.08, 1.28, 1.42, frente, 1.72, z + dz);
      // variação: vidro refletindo céu, cortina clara ou luz quente de dentro
      const vidro = [MATS.vidro, MATS.vidroCortina, MATS.vidroQuente][(i + j) % 3];
      caixa(coleta, vidro, 0.1, 1.08, 1.2, frente - lado * 0.015, 1.72, z + dz);
      caixa(coleta, MATS.branco, 0.11, 1.08, 0.07, frente - lado * 0.025, 1.72, z + dz);
      caixa(coleta, MATS.branco, 0.11, 0.07, 1.2, frente - lado * 0.025, 1.72, z + dz);
      // floreira sob a janela
      caixa(coleta, MATS.tijolo, 0.3, 0.22, 1.3, frente - lado * 0.12, 1.0, z + dz);
      for (let f = 0; f < 4; f++)
        esfera(coleta, mat([0xd94f6a, 0xf2b544, 0xe86a92, 0xf5f0e6][(i + f) % 4]),
          0.09, frente - lado * 0.14, 1.16, z + dz - 0.45 + f * 0.3);
    });
    // varanda coberta sobre a porta, com colunas
    caixa(coleta, i % 2 ? MATS.telha : MATS.telha2, 1.5, 0.09, 2.3,
      frente - lado * 0.72, 2.52, z - 1.7);
    for (const dz of [-2.65, -0.75])
      cilindro(coleta, MATS.branco, 0.055, 0.055, 2.45, frente - lado * 1.38, 1.22, z + dz, 0, 0, 8);
    caixa(coleta, MATS.concreto, 1.6, 0.12, 2.4, frente - lado * 0.75, 0.06, z - 1.7);
    // cerca de madeira baixa no jardim da frente (trecho sem garagem)
    for (let j = 0; j < 9; j++)
      caixa(coleta, MATS.branco, 0.05, 0.62, 0.11, lado * 6.62, 0.31, z - 5.6 + j * 0.42);
    caixa(coleta, MATS.branco, 0.04, 0.07, 3.5, lado * 6.62, 0.48, z - 3.92);
    // canteiro de flores junto à fachada
    caixa(coleta, mat(0x4a3524), 0.55, 0.16, 6.4, frente - lado * 0.42, 0.08, z - 0.4);
    for (let j = 0; j < 16; j++)
      esfera(coleta, mat([0xd94f6a, 0xf2b544, 0xe86a92, 0xf5f0e6, 0xc23b2e][(i + j) % 5]),
        0.085, frente - lado * (0.3 + (j % 3) * 0.14), 0.24, z - 3.3 + j * 0.4);
    for (let j = 0; j < 10; j++)
      esfera(coleta, MATS.folha2, 0.14, frente - lado * 0.45, 0.2, z - 3.1 + j * 0.62, 1, 0.7, 1);
    // número da casa ao lado da porta + luminária de varanda acesa
    por(coleta, MATS.numeros[(i + (lado > 0 ? 2 : 0)) % MATS.numeros.length], new THREE.PlaneGeometry(0.42, 0.27),
      frente - lado * 0.06, 1.95, z - 0.95, 0, lado > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
    esfera(coleta, MATS.farol, 0.09, frente - lado * 0.16, 2.32, z - 1.7);
    // segundo andar ocasional, com janelas acesas de fim de tarde
    if (i % 3 === 0) {
      caixa(coleta, parede, 5.6, 2.5, 6.8, x + lado * 0.4, altura + 1.25, z - 0.4);
      por(coleta, i % 2 ? MATS.telha2 : MATS.telha,
        geoTelhado(6.4, 1.5, 7.6), x + lado * 0.4, altura + 2.48, z - 0.4);
      for (const dz of [-2.2, 0.2, 2.4]) {
        caixa(coleta, MATS.branco, 0.08, 1.1, 1.05, x - lado * 2.42, altura + 1.3, z - 0.4 + dz);
        caixa(coleta, (i + dz > 0) ? MATS.vidroQuente : MATS.vidro,
          0.1, 0.92, 0.88, x - lado * 2.44, altura + 1.3, z - 0.4 + dz);
      }
    }
    // carro na entrada da garagem em algumas casas
    if (i % 2 === 0) {
      const corGaragem = pinturaCarro(CORES_CARRO[(i + 2) % CORES_CARRO.length]);
      const gx = lado * 8.5, gz = z + 5.15;
      caixa(coleta, corGaragem, 4.15, 0.55, 1.72, gx, 0.58, gz);
      caixa(coleta, MATS.vidro, 2.0, 0.55, 1.52, gx + lado * 0.15, 1.08, gz);
      caixa(coleta, corGaragem, 2.12, 0.1, 1.6, gx + lado * 0.15, 1.4, gz);
      for (const dx of [-1.4, 1.4]) for (const dz of [-0.78, 0.78]) {
        cilindro(coleta, MATS.pneu, 0.33, 0.33, 0.22, gx + dx, 0.33, gz + dz, Math.PI / 2, 0, 16);
        cilindro(coleta, MATS.cromo, 0.16, 0.16, 0.24, gx + dx, 0.33, gz + dz, Math.PI / 2, 0, 12);
      }
      caixa(coleta, MATS.farol, 0.06, 0.14, 0.34, gx - lado * 2.09, 0.64, gz - 0.52);
      caixa(coleta, MATS.farol, 0.06, 0.14, 0.34, gx - lado * 2.09, 0.64, gz + 0.52);
    }
    // chaminé de tijolo
    caixa(coleta, MATS.tijolo, 0.55, 1.5, 0.55, x + lado * 1.8, altura + 1.15, z - 2.4);
    caixa(coleta, MATS.concreto, 0.72, 0.14, 0.72, x + lado * 1.8, altura + 1.95, z - 2.4);
    // muro baixo de tijolo com abertura pra entrada + cerca viva
    caixa(coleta, MATS.tijolo, 0.32, 0.78, 7.2, lado * 6.65, 0.39, z - 2.2);
    caixa(coleta, MATS.concreto, 0.42, 0.1, 7.3, lado * 6.65, 0.83, z - 2.2);
    for (let j = 0; j < 5; j++)
      esfera(coleta, MATS.cercaViva, 0.52, lado * 7.25, 0.48, z - 5.1 + j * 1.45, 0.78, 0.72, 1.25);
    // caixa de correio junto à calçada
    caixa(coleta, MATS.metal, 0.34, 0.3, 0.55, lado * 6.35, 0.92, z + 3.45);
    caixa(coleta, MATS.tronco, 0.09, 0.8, 0.09, lado * 6.35, 0.4, z + 3.45);
  }
  // Faixas da rua (largura 7,6 m, meio-fio interno em |x| = 3,78):
  // estacionamento |x| 2,0..3,8 (carro centro +-2,88, corpo 1,74 ->
  // 2,01..3,75, encostado no meio-fio); rolamento -2,0..0 e 0..2,0.
  // Personagem corre em x = -1,0 (faixa dele, sentido +z); o carro em
  // movimento vem na contramão em x = +1,0 (corpo 0,13..1,87), sem
  // sobrepor estacionado (folga 0,14) nem o personagem (folga 0,82).
  const X_ESTACIONADO = 2.88, X_PERSONAGEM = -1.0, X_CONTRAMAO = 1.0;
  function carro(coleta, lado, z, i) {
    // frente no sentido da via daquele lado: lado -1 anda pra +z, +1 pra -z
    const x = lado * X_ESTACIONADO, dir = -lado;
    const cor = pinturaCarro(CORES_CARRO[i % CORES_CARRO.length]);
    caixa(coleta, cor, 1.74, 0.52, 4.35, x, 0.55, z);
    caixa(coleta, MATS.vidro, 1.54, 0.52, 2.05, x, 1.03, z - dir * 0.18);
    caixa(coleta, cor, 1.62, 0.1, 2.18, x, 1.32, z - dir * 0.18);
    for (const dx of [-0.8, 0.8]) for (const dz of [-1.45, 1.45]) {
      cilindro(coleta, MATS.pneu, 0.34, 0.34, 0.24, x + dx, 0.34, z + dz, 0, Math.PI / 2, 18);
      cilindro(coleta, MATS.cromo, 0.17, 0.17, 0.26, x + dx, 0.34, z + dz, 0, Math.PI / 2, 14);
    }
    caixa(coleta, MATS.cromo, 1.78, 0.05, 4.38, x, 0.78, z); // friso lateral
    caixa(coleta, MATS.lanterna, 0.36, 0.13, 0.06, x - 0.55, 0.66, z - dir * 2.2); // lanternas
    caixa(coleta, MATS.lanterna, 0.36, 0.13, 0.06, x + 0.55, 0.66, z - dir * 2.2);
    caixa(coleta, MATS.branco, 0.52, 0.15, 0.04, x, 0.45, z - dir * 2.24); // placa
    caixa(coleta, MATS.farol, 0.34, 0.14, 0.06, x - 0.55, 0.62, z + dir * 2.2); // faróis
    caixa(coleta, MATS.farol, 0.34, 0.14, 0.06, x + 0.55, 0.62, z + dir * 2.2);
    caixa(coleta, MATS.metal, 1.78, 0.16, 0.12, x, 0.34, z + dir * 2.22);
    caixa(coleta, MATS.metal, 1.78, 0.16, 0.12, x, 0.34, z - dir * 2.22);
    // sombra de contato sob o carro, retrovisores, maçanetas e linhas de porta
    por(coleta, new THREE.MeshBasicMaterial({ color: 0x0a0d10, transparent: true, opacity: 0.34 }),
      new THREE.PlaneGeometry(1.95, 4.75), x, 0.012, z, -Math.PI / 2, 0, 0);
    for (const dx of [-0.86, 0.86]) {
      caixa(coleta, cor, 0.12, 0.11, 0.24, x + dx, 1.08, z + dir * 0.78);
      caixa(coleta, MATS.metal, 0.03, 0.045, 0.3, x + dx * 0.99, 0.86, z - dir * 0.15);
      caixa(coleta, MATS.metal, 0.03, 0.045, 0.3, x + dx * 0.99, 0.86, z + dir * 0.72);
      caixa(coleta, mat(0x14171a), 0.02, 0.5, 0.035, x + dx * 0.99, 0.62, z + dir * 0.32);
      // arco da caixa de roda
      por(coleta, mat(0x14171a), new THREE.TorusGeometry(0.4, 0.045, 6, 14, Math.PI),
        x + dx * 0.93, 0.36, z - 1.45, 0, Math.PI / 2, 0);
      por(coleta, mat(0x14171a), new THREE.TorusGeometry(0.4, 0.045, 6, 14, Math.PI),
        x + dx * 0.93, 0.36, z + 1.45, 0, Math.PI / 2, 0);
    }
    // grade frontal e escapamento
    caixa(coleta, mat(0x1c2126, 0.5), 0.9, 0.18, 0.05, x, 0.52, z + dir * 2.2);
    cilindro(coleta, MATS.cromo, 0.045, 0.045, 0.22, x + 0.62, 0.22, z - dir * 2.28, Math.PI / 2, 0, 10);
  }
  function posteComFios(coleta, grupo, z) {
    const x = -6.15;
    cilindro(coleta, MATS.poste, 0.09, 0.13, 6.6, x, 3.3, z);
    caixa(coleta, MATS.poste, 1.7, 0.13, 0.13, x, 6.25, z);
    caixa(coleta, MATS.poste, 1.25, 0.11, 0.11, x, 5.78, z);
    cilindro(coleta, MATS.metal, 0.24, 0.24, 0.72, x + 0.42, 5.35, z);
    // três fios com barriga até o próximo poste (mesmo espaçamento do bloco)
    const fioMat = new THREE.LineBasicMaterial({ color: 0x20262d, transparent: true, opacity: 0.82 });
    for (const [dx, y] of [[-0.78, 6.32], [0, 6.42], [0.78, 6.32], [-0.55, 5.85], [0.55, 5.85]]) {
      const pontos = [];
      for (let s = 0; s <= 12; s++) {
        const u = s / 12;
        pontos.push(new THREE.Vector3(x + dx, y - Math.sin(u * Math.PI) * 0.34, z + u * BLOCO));
      }
      grupo.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pontos), fioMat));
    }
  }
  function luminaria(coleta, z) {
    cilindro(coleta, MATS.metal, 0.055, 0.075, 5.2, 4.35, 2.6, z);
    caixa(coleta, MATS.metal, 1.05, 0.09, 0.09, 3.9, 5.18, z);
    caixa(coleta, MATS.farol, 0.52, 0.1, 0.24, 3.45, 5.12, z);
  }

  for (let i = 0; i < BLOCOS; i++) {
    const grupo = new THREE.Group();
    grupo.userData.estacao = -14 + i * BLOCO; // posição absoluta na rota
    const coleta = novoColetor();
    casa(coleta, -1, 0, i);
    casa(coleta, 1, 0, i + 2);
    arvore(coleta, -7.9, -5.7, 1.02 + (i % 3) * 0.12, i % 2 ? 1 : -1);
    if (i % 2) palmeira(coleta, 7.65, -5.9); else arvore(coleta, 7.85, -5.8, 0.94, 1);
    arvore(coleta, i % 2 ? -8.3 : 8.3, 6.15, 0.82, -1);
    posteComFios(coleta, grupo, -7);
    luminaria(coleta, 0);
    if (i % 3 === 0) carro(coleta, i % 2 ? 1 : -1, 2.4, i);
    if (i % 3 === 2) carro(coleta, i % 2 ? -1 : 1, -3.4, i + 1);
    // faixa de pedestre ocasional, em mesh separado: só aparece em
    // trecho reto (visibilidade decidida pela curvatura na estação dela)
    if (i % 3 === 1) {
      const coletaFaixa = novoColetor();
      for (let f = 0; f < 7; f++)
        caixa(coletaFaixa, MATS.branco, 0.62, 0.02, 2.5, -3.05 + f * 1.02, 0.011, -6.2);
      caixa(coletaFaixa, MATS.branco, 7.3, 0.02, 0.34, 0, 0.011, -4.55); // linha de retenção
      for (const [material, geos] of coletaFaixa) {
        const faixa = new THREE.Mesh(mergeGeometries(geos, false), material);
        faixa.receiveShadow = true;
        grupo.add(faixa);
        grupo.userData.faixaPedestre = faixa;
        geos.forEach((g) => g.dispose());
      }
    }
    // arbustos e tufos ao longo da calçada, dos dois lados
    for (const ladoArbusto of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const az = -5.4 + j * 3.6 + ((i + j) % 3) * 0.5;
        esfera(coleta, [MATS.cercaViva, MATS.folha, MATS.folha2][(i + j) % 3],
          0.42 + ((i * 7 + j * 3) % 4) * 0.07, ladoArbusto * 6.45, 0.34, az, 1, 0.78, 1.15);
        if ((i + j) % 2 === 0)
          esfera(coleta, mat([0xd94f6a, 0xf2b544, 0xe86a92][(i + j) % 3]),
            0.1, ladoArbusto * 6.25, 0.58, az + 0.3);
      }
    }
    // bueiro redondo + remendo de asfalto no leito da rua
    cilindro(coleta, mat(0x23272c, 0.6), 0.42, 0.42, 0.025, (i % 2 ? 2.45 : -2.45), 0.013, -4.5, 0, 0, 20);
    cilindro(coleta, mat(0x394048, 0.6), 0.34, 0.34, 0.03, (i % 2 ? 2.45 : -2.45), 0.016, -4.5, 0, 0, 20);
    // Remendo intencional, mas chapado e fosco parecia buraco
    // retangular na pista molhada: mesma cor base do asfalto,
    // reflexo de ceu parecido com o da pista e tamanho menor.
    caixa(coleta, Object.assign(mat(0x363c42, 0.55), { envMapIntensity: 1.15 }),
      1.4, 0.014, 2.1, (i % 2 ? -1.6 : 1.7), 0.007, 4.6, 0.04);
    // meio-fio pintado de amarelo num trecho e branco em outro
    caixa(coleta, mat(0xe8b93e), 0.3, 0.21, 3.4, -3.92, 0.105, 2.8);
    caixa(coleta, MATS.branco, 0.3, 0.21, 3.4, 3.92, 0.105, -1.6);
    // faixa de grama entre calçada e lotes, com arbustos baixos
    caixa(coleta, mat(0x5d9b45), 0.85, 0.05, BLOCO, -6.62, 0.025, 0);
    caixa(coleta, mat(0x5d9b45), 0.85, 0.05, BLOCO, 6.62, 0.025, 0);
    // lixeira e hidrante ocasionais, detalhe de rua
    if (i % 2 === 0) cilindro(coleta, mat(0x38604a), 0.3, 0.26, 0.78, 5.85, 0.39, 6.1);
    if (i % 3 === 1) { // placa de rua original na esquina
      cilindro(coleta, MATS.metal, 0.045, 0.045, 2.9, -5.7, 1.45, -6.6);
      por(coleta, MATS.placa, new THREE.BoxGeometry(1.9, 0.3, 0.04), -5.7, 2.72, -6.6, 0, 0.5, 0);
      cilindro(coleta, MATS.metal, 0.045, 0.045, 2.9, 5.7, 1.45, 6.4);
      por(coleta, MATS.placa, new THREE.BoxGeometry(1.9, 0.3, 0.04), 5.7, 2.72, 6.4, 0, -0.5, 0);
    }
    if (i % 4 === 2) { // cone de trânsito + banco na calçada
      por(coleta, mat(0xe8641e), new THREE.ConeGeometry(0.24, 0.62, 14), 4.6, 0.31, 4.2);
      cilindro(coleta, MATS.branco, 0.17, 0.2, 0.14, 4.6, 0.34, 4.2);
      caixa(coleta, MATS.tronco, 0.5, 0.08, 1.9, -5.6, 0.48, 3.4);
      caixa(coleta, MATS.tronco, 0.08, 0.5, 1.9, -5.88, 0.78, 3.4);
      caixa(coleta, MATS.metal, 0.42, 0.45, 0.08, -5.6, 0.22, 2.65);
      caixa(coleta, MATS.metal, 0.42, 0.45, 0.08, -5.6, 0.22, 4.15);
    }
    if (i % 4 === 1) {
      cilindro(coleta, mat(0xc23b2e), 0.14, 0.17, 0.58, -5.8, 0.29, 5.8);
      esfera(coleta, mat(0xc23b2e), 0.15, -5.8, 0.62, 5.8);
    }
    // raios de sol fake entre as copas: 2 planos aditivos inclinados
    // por quarteirao, opacidade 0.10, sem volumetria de verdade.
    for (const [rx, rz] of [[-7.6, -4.5], [7.8, 3.5]]) {
      const geoRaio = new THREE.PlaneGeometry(1.5, 8.5);
      geoRaio.rotateZ(0.52); geoRaio.rotateY(rx < 0 ? 0.5 : -0.5);
      por(coleta, MATS.raioSol, geoRaio, rx, 3.1, rz);
    }
    for (const [material, geos] of coleta) {
      const m = new THREE.Mesh(mergeGeometries(geos, false), material);
      if (material === MATS.raioSol) {
        m.castShadow = false; m.receiveShadow = false; m.renderOrder = 3;
      } else {
        m.castShadow = true; m.receiveShadow = true;
        // sombra recortada das folhas (mapa de sombras existente, 1024)
        if (material.alphaTest > 0 && material.map)
          m.customDepthMaterial = new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
            map: material.map, alphaTest: material.alphaTest, side: THREE.DoubleSide });
      }
      grupo.add(m);
      geos.forEach((g) => g.dispose());
    }
    scene.add(grupo); passantes.push(grupo);
  }


  // Trânsito coerente: um carro por vez na faixa ao lado (x = +1,0).
  // Na maioria das passagens ele vem na contramão (frente -z, faróis
  // pra câmera); de vez em quando, com a faixa livre, um carro no mesmo
  // sentido ultrapassa o personagem (frente +z, lanternas pra câmera).
  // Nunca os dois juntos, nunca na faixa do personagem (x = -1,0) nem
  // sobre os estacionados (|x| >= 2,01). O som de carro dispara junto
  // com a passagem visual, não mais em timer aleatório.
  function criarCarroTransito(cor, frenteNegativa) {
    const g = new THREE.Group();
    const pintura = pinturaCarro(cor);
    const dir = frenteNegativa ? -1 : 1;
    g.add(mesh(new THREE.BoxGeometry(1.74, 0.62, 4.3), pintura, 0, 0.62, 0));
    g.add(mesh(new THREE.BoxGeometry(1.58, 0.58, 2.15), MATS.vidro, 0, 1.18, -dir * 0.12));
    g.add(mesh(new THREE.BoxGeometry(1.66, 0.09, 2.25), pintura, 0, 1.5, -dir * 0.12));
    for (const dx of [-0.8, 0.8]) for (const dz of [-1.42, 1.42]) {
      const roda = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18), MATS.pneu, dx, 0.34, dz);
      roda.rotation.z = Math.PI / 2; g.add(roda);
      const calota = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 14), MATS.cromo, dx, 0.34, dz);
      calota.rotation.z = Math.PI / 2; g.add(calota);
    }
    const farolMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffdf8a, emissiveIntensity: 1.7, roughness: 0.3 });
    const lanternaMat = new THREE.MeshStandardMaterial({ color: 0xc22e2e, emissive: 0x8f1414, emissiveIntensity: 0.9, roughness: 0.35 });
    for (const dx of [-0.58, 0.58]) {
      g.add(mesh(new THREE.BoxGeometry(0.42, 0.16, 0.06), farolMat, dx, 0.72, dir * 2.16));
      g.add(mesh(new THREE.BoxGeometry(0.42, 0.14, 0.06), lanternaMat, dx, 0.74, -dir * 2.16));
      g.add(mesh(new THREE.BoxGeometry(0.12, 0.11, 0.24), pintura, dx * 1.48, 1.1, dir * 0.8));
    }
    g.add(mesh(new THREE.BoxGeometry(0.52, 0.15, 0.04), MATS.branco, 0, 0.45, -dir * 2.18));
    // Spray de pista molhada atras dos pneus: 160 pontos calculados no
    // vertex shader (tempo + semente), zero custo de CPU por particula
    // e so aparece com o carro em movimento (grupo visivel). Opacidade
    // baixa e contagem pequena pra nao virar nevoa nem pesar no iPhone.
    const N_SPRAY = 160;
    const sementes = new Float32Array(N_SPRAY * 4);
    for (let i = 0; i < N_SPRAY; i++) {
      sementes[i * 4] = Math.random();                    // fase
      sementes[i * 4 + 1] = i % 2 ? 0.8 : -0.8;           // pneu esq/dir
      sementes[i * 4 + 2] = 0.7 + Math.random() * 0.7;    // forca
      sementes[i * 4 + 3] = Math.random() - 0.5;          // espalha lateral
    }
    const geoSpray = new THREE.BufferGeometry();
    geoSpray.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_SPRAY * 3), 3));
    geoSpray.setAttribute('semente', new THREE.BufferAttribute(sementes, 4));
    const matSpray = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { tempo: { value: 0 }, dir: { value: dir } },
      vertexShader: 'attribute vec4 semente; uniform float tempo; uniform float dir; varying float vVida;' +
        'void main(){ float vida = fract(tempo * 1.9 * semente.z + semente.x); vVida = vida;' +
        ' vec3 p = vec3(semente.y + semente.w * vida * 0.55,' +
        '   0.16 + vida * 0.85 * semente.z - vida * vida * 0.8,' +
        '   -dir * (1.5 + vida * 2.6 * semente.z));' +
        ' vec4 mv = modelViewMatrix * vec4(p, 1.0);' +
        ' gl_PointSize = (2.0 + vida * 9.0) * (120.0 / -mv.z) * 0.06;' +
        ' gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vVida;' +
        'void main(){ vec2 q = gl_PointCoord - 0.5;' +
        ' float a = smoothstep(0.5, 0.08, length(q)) * (1.0 - vVida) * 0.30;' +
        ' if (a < 0.004) discard;' +
        ' gl_FragColor = vec4(vec3(0.88, 0.93, 0.97), a); }'
    });
    const spray = new THREE.Points(geoSpray, matSpray);
    spray.frustumCulled = false; spray.renderOrder = 4;
    g.add(spray);
    g.userData.matSpray = matSpray;
    // materiais proprios pra poder desvanecer quando o carro passa
    // entre a camera (girada de lado) e o personagem, em vez de
    // atravessar a tela/clipar (video do Carlos, carro vermelho)
    const materiaisFade = [];
    g.traverse((o) => {
      if (o.isMesh) {
        o.material = o.material.clone();
        o.material.transparent = true;
        materiaisFade.push(o.material);
      }
    });
    g.userData.materiaisFade = materiaisFade;
    g.userData.spray = spray;
    g.position.set(X_CONTRAMAO, 0, 400); // reposicionado pela rota ao ativar
    g.visible = false;
    scene.add(g);
    return g;
  }
  const carroContramao = criarCarroTransito(0x315f9e, true);
  const carroUltrapassa = criarCarroTransito(0xb83a32, false);
  const transito = { ativo: null, espera: 2.5, somTocou: false, s: 400 }; // s = estação relativa ao personagem
  function atualizarTransito(dt, velocidade) {
    if (!transito.ativo) {
      transito.espera -= dt;
      if (transito.espera <= 0) {
        // ~1 em 3 passagens é ultrapassagem no mesmo sentido
        const ultrapassa = Math.random() < 0.34;
        transito.ativo = ultrapassa ? 'ultrapassa' : 'contramao';
        transito.somTocou = false;
        const carro = ultrapassa ? carroUltrapassa : carroContramao;
        carro.visible = true;
        transito.s = ultrapassa ? -34 : 108; // atrás da câmera / longe à frente
      }
      return;
    }
    const ultrapassa = transito.ativo === 'ultrapassa';
    const carro = ultrapassa ? carroUltrapassa : carroContramao;
    // contramão: fecha a distância; ultrapassagem: ~6 m/s mais rápido
    transito.s += (ultrapassa ? 6.2 : -(velocidade + 7.5)) * dt;
    // segue a linha de centro na faixa dele (x = +1,0), virando junto
    const ponto = pontoRota(transito.s, X_CONTRAMAO);
    carro.position.set(ponto.x, transito.s * gradeVisual(), ponto.z);
    carro.rotation.order = 'YXZ';
    carro.rotation.y = ponto.theta;
    carro.rotation.x = -Math.atan(gradeVisual());
    // desvanecer perto da camera: nao atravessa a tela nem clipa
    const distCamera = camera.position.distanceTo(carro.position);
    const opacidade = Math.max(0.1, Math.min(1, (distCamera - 2.4) / 2.4));
    for (const m of carro.userData.materiaisFade) {
      m.opacity = opacidade;
      m.depthWrite = opacidade > 0.9;
    }
    if (carro.userData.spray) carro.userData.spray.visible = opacidade > 0.5;
    if (carro.userData.matSpray) carro.userData.matSpray.uniforms.tempo.value += dt;
    // som casado com a passagem: dispara quando o carro está chegando
    const chegando = ultrapassa
      ? transito.s > -16 && transito.s < 2
      : transito.s < 34 && transito.s > 2;
    if (chegando && !transito.somTocou) {
      transito.somTocou = true;
      passarCarro();
    }
    const saiu = ultrapassa ? transito.s > 112 : transito.s < -30;
    if (saiu) {
      carro.visible = false;
      transito.ativo = null;
      transito.espera = 5 + Math.random() * 9; // rua calma entre passagens
    }
  }

  // nuvens low-poly
  const nuvens = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    const nuvemMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.88, emissive: 0xffe9d2, emissiveIntensity: 0.32 });
    const nuvemSombra = new THREE.MeshStandardMaterial({ color: 0xb9c8dd, roughness: 1, transparent: true, opacity: 0.8, emissive: 0x8fa5c4, emissiveIntensity: 0.22 });
    for (let j = 0; j < 7; j++) {
      const s = mesh(new THREE.SphereGeometry(1.15 + Math.sin(j * 2.1) * 0.55, 14, 11), j % 3 === 2 ? nuvemSombra : nuvemMat,
        j * 1.25 - 3.6, Math.sin(j * 1.7) * 0.42 + (j === 3 ? 0.55 : 0), Math.cos(j * 2.3) * 0.7);
      s.scale.set(1.35, 0.5, 1); s.castShadow = false; s.receiveShadow = false; g.add(s);
    }
    g.position.set(-30 + (i * 13 % 60), 19 + (i * 7 % 8), 18 + i * 12);
    scene.add(g); nuvens.push(g);
  }

  // pássaros ao longe atravessando o céu (voam no +x). Corpo central
  // fixo e asas presas por pivô NA RAIZ, girando em torno do eixo
  // longitudinal (x, roll): a raiz nunca sai do corpo, sem gap no meio
  // em nenhum ângulo do bater. (Antes cada asa girava em torno do
  // próprio centro e as raízes se afastavam — "se abrindo no meio".)
  const passaros = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    const asaMat = new THREE.MeshBasicMaterial({ color: 0x2b3a4a, side: THREE.DoubleSide });
    const corpo = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), asaMat);
    corpo.scale.set(2.4, 0.62, 0.62); g.add(corpo);
    const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), asaMat);
    cabeca.position.set(0.34, 0.03, 0); g.add(cabeca);
    const cauda = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 4), asaMat);
    cauda.rotation.z = Math.PI / 2; cauda.scale.z = 0.25;
    cauda.position.set(-0.42, 0, 0); g.add(cauda);
    const asas = [];
    for (const lado of [-1, 1]) {
      const pivo = new THREE.Group(); // pivô na raiz da asa, junto ao corpo
      const geoAsa = new THREE.PlaneGeometry(0.30, 0.88);
      geoAsa.rotateX(-Math.PI / 2);            // deita no plano XZ
      geoAsa.translate(0, 0, lado * 0.44);     // raiz na origem do pivô
      const asa = new THREE.Mesh(geoAsa, asaMat);
      pivo.add(asa);
      pivo.userData.lado = lado;
      g.add(pivo); asas.push(pivo);
    }
    g.position.set(-34 + i * 7, 15 + (i % 3) * 2.2, 34 + i * 9);
    g.userData.fase = i * 1.37;
    g.userData.asas = asas;
    scene.add(g); passaros.push(g);
  }
  // (folhas caindo removidas a pedido do Carlos: menos processamento)
  // Sombra de contato suave sob os pés, somando com a sombra real do
  // sol: plano DEITADO (rotation.x = -PI/2) com gradiente radial,
  // pulsa de leve com a passada. (A antiga "vara" era overflow de
  // Int16 no cabelo da malha anatômica, não este plano.)
  const sombraContato = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(10,14,20,.5)');
    grad.addColorStop(0.55, 'rgba(10,14,20,.28)');
    grad.addColorStop(1, 'rgba(10,14,20,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.7),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c),
        transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(X_PERSONAGEM, 0.015, 0.1);
    m.renderOrder = 2;
    scene.add(m);
    return m;
  })();

  // ---------- personagem vestido ----------
  let modelo = null, mixer = null, acoes = {}, ossos = {};
  // ladeira-v2 (video do Carlos): o pitch antigo era +0,75*atan(grade),
  // ou seja, a ponta do pe apontava pra BAIXO enquanto a rua sobe pra
  // frente — pe afundando no asfalto e corpo andando reto. A sola tem
  // que acompanhar o plano y = grade*z: rotation.x = -atan(grade),
  // mais um fio de inclinacao pra frente em relacao a rua. A altura
  // sobe so 8 mm na grade maxima pra sola nao raspar no asfalto
  // durante o ciclo, sem parecer flutuando. A sombra de contato
  // deita no mesmo plano inclinado.
  function aplicarPosturaPersonagem(inclinacaoExtra = 0.018) {
    const grade = gradeVisual();
    const pitchRua = Math.atan(grade);
    if (modelo) {
      modelo.rotation.x = -pitchRua + inclinacaoExtra;
      modelo.position.y = (personagemAtivo === 'mulher' ? -0.025 : 0) +
        Math.min(0.008, grade * 0.045);
    }
    sombraContato.rotation.x = -Math.PI / 2 + pitchRua;
    sombraContato.position.y = 0.015 + grade * 0.1;
  }

  // ---------- personalização: tom de pele + homem/mulher ----------
  // Só os 3 tons mais escuros (pedido do Carlos); os índices 2/3/4 são
  // mantidos pra escolha salva antiga migrar sem confusão. A cor base
  // pintada na malha é o tom 2, do qual os outros deslocam.
  const TONS_PELE = [
    { pele: 0xf3d2ae, sombra: 0xd9ab7d },
    { pele: 0xe7b98c, sombra: 0xc78f5c },
    { pele: 0xdfa06f, sombra: 0xc98552 },
    { pele: 0xb97a4b, sombra: 0x96592f },
    { pele: 0x7c4a2d, sombra: 0x5d3319 }
  ];
  const lerPreferencia = (chave, padrao) => {
    try { return localStorage.getItem(chave) ?? padrao; } catch { return padrao; }
  };
  const salvarPreferencia = (chave, valor) => {
    try { localStorage.setItem(chave, valor); } catch { /* aparelho sem storage */ }
  };
  // migração: tom salvo removido (0/1, os dois claros) cai pro mais
  // próximo que restou (2); valor inválido também volta pro 2
  let tomPele = parseInt(lerPreferencia('esteira:rua3d:tom', lerPreferencia('corrida:tomPele', '2')), 10);
  if (!Number.isFinite(tomPele) || tomPele < 2) tomPele = 2;
  if (tomPele > 4) tomPele = 4;
  let personagemMulher = lerPreferencia('esteira:rua3d:personagem', lerPreferencia('corrida:personagem', 'homem')) === 'mulher';

  function atualizarBotoesPersonalizacao() {
    if (opcoes.onPersonalizacao) opcoes.onPersonalizacao(personagemMulher ? 'mulher' : 'homem', tomPele);
  }
  function aplicarPersonalizacao() {
    precisaQuadro = true;
    atualizarBotoesPersonalizacao();
    atualizarTomHomem();
    atualizarTomMulher();
    sincronizarPersonagem();
  }
  atualizarBotoesPersonalizacao();

  // ---------- personagens: homem e mulher são modelos separados ----------
  // Homem: "Man Base Mesh" do Grab3D, CC0 (camiseta, shorts, walk/run
  // próprios; textura recolorida offline: camiseta azul, shorts escuro e
  // tênis laranja de sola branca só nos pés).
  // Mulher: "Female Athlete" do Grab3D, CC0, já feminina de origem
  // (regata, legging, tênis, rabo de cavalo trançado), walk/run próprios.
  // Os dois nascem com corpo/roupa/textura no mesmo padrão; deformar a
  // malha anatômica antiga tinha chegado no limite.
  const personagens = { homem: null, mulher: null };
  let personagemAtivo = 'homem';
  let carregandoMulher = false;
  function ativarPersonagem(qual) {
    const p = personagens[qual];
    if (!p) return;
    personagemAtivo = qual;
    for (const k in personagens)
      if (personagens[k]) personagens[k].modelo.visible = k === qual;
    modelo = p.modelo; mixer = p.mixer; acoes = p.acoes; ossos = p.ossos;
    aplicarPosturaPersonagem(0.018);
    for (const nome in acoes) acoes[nome].stop();
    if (pausado) {
      // treino parado: troca o personagem e continua parado, numa pose
      // congelada bonita (sem fade pendente nem T-pose)
      poseCongelada = false;
      congelarPoseNeutra();
    } else if (acoes[modo]) acoes[modo].reset().fadeIn(0.3).play();
  }
  function sincronizarPersonagem() {
    if (personagemMulher) {
      if (personagens.mulher) {
        if (personagemAtivo !== 'mulher') ativarPersonagem('mulher');
      } else carregarMulher();
    } else if (personagens.homem && personagemAtivo !== 'homem') {
      ativarPersonagem('homem');
    }
  }
  // Tom de pele nos dois: a textura já traz pele, roupa e cabelo
  // pintados; um tint no material inteiro tingiria a roupa junto.
  // Homem: a classificação foi assada offline na textura por região/UV
  // (geometria + cor original) — pele tem alfa 128, todo o resto alfa
  // 255; o shader só lê essa máscara, sem adivinhar cor nem posição.
  // Mulher: segue a máscara por cor de pele (vermelho > verde > azul,
  // sem vermelho saturado de roupa nem branco de tênis), intacta.
  const uniformsTom = { homem: null, mulher: null };
  const BASE_PELE = { homem: 0xdca588, mulher: 0xa06a48 };
  function prepararMaterialPele(mat, qual) {
    mat.customProgramCacheKey = () => 'tom-pele-' + qual;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.tomPele = { value: new THREE.Vector3(1, 1, 1) };
      uniformsTom[qual] = shader.uniforms.tomPele;
      shader.vertexShader = 'varying vec3 vPosicaoLocal; varying vec3 vNormalLocal;\n' +
        shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n vPosicaoLocal = position; vNormalLocal = normal;');
      // listras-personagem-v3: roupa do homem achatada de vez
      // (cor solida + sombra suave, webp lossless — o lossy
      // reintroduzia pontinhos nas bordas das ilhas). v2: a
      // causa era trama halftone de
      // pontinhos assada na textura dos dois GLBs (salpicado na
      // camiseta/shorts no iPhone). Textura limpa offline por
      // categoria de cor; sem mip bias (ele agucava os pontos).
      shader.fragmentShader = 'uniform vec3 tomPele; varying vec3 vPosicaoLocal; varying vec3 vNormalLocal;\n' +
        shader.fragmentShader.replace('#include <map_fragment>',
          `#include <map_fragment>
          {
            vec3 c = diffuseColor.rgb;
            ${qual === 'homem' ? `
            // listras v5: mascara mais estreita — a transicao larga
            // (0,60-0,70) deixava a borda pele/roupa meio tingida nos
            // mips, pontinhos nos bracos/pernas.
            float mascaraPele = 1.0 - smoothstep(0.54, 0.62, diffuseColor.a);
            // A POSITION do GLB web é quantizada/normalizada:
            // x/z x0,900 e y de -1..1 -> 0..1,8 m.
            vec3 pLocal = vec3(vPosicaoLocal.x * 0.900,
                               (vPosicaoLocal.y + 1.0) * 0.900,
                               vPosicaoLocal.z * 0.900);
            // listras v7: precedencia unica pele x roupa. A v6
            // resolveu as juntas (pele dos membros em cor constante
            // do tom), mas a mascara dilatada (alfa<0,82) capturava
            // os pixels de costura da roupa — alfa intermediario nos
            // mips — e o bloco de roupa exigia peleMembro<0,5, entao
            // os risquinhos voltaram pra camiseta/shorts. Agora e
            // uma cadeia so, com fronteiras medidas no modelo (pose
            // base): torso |x|<=0,20, manga |x|<=0,32 em y 1,25-1,45,
            // shorts |x|<=0,22 em y 0,55-0,95, bracos/maos |x|>=0,27.
            // 1) pele forte (alfa~128) sempre pele; 2) nucleo da
            // roupa vence o alfa ambiguo de costura; 3) pele de
            // membro constante fora do nucleo; 4) cor de roupa fora
            // do nucleo (bordas de manga/shorts). Rosto/cabelo fora
            // das zonas; tenis repinta depois.
            float peleForte = step(0.5, mascaraPele);
            float zonaAntebraco = step(0.62, pLocal.y) *
              (1.0 - step(1.18, pLocal.y)) *
              step(0.27, abs(pLocal.x));
            float zonaPerna = step(0.10, pLocal.y) *
              (1.0 - step(0.58, pLocal.y)) *
              step(0.04, abs(pLocal.x)) *
              (1.0 - step(0.32, abs(pLocal.x)));
            float peleMembro = max(zonaAntebraco, zonaPerna);
            peleMembro = max(peleMembro,
              (1.0 - step(0.82, diffuseColor.a)) *
              (1.0 - step(1.42, pLocal.y)));
            float zonaShorts = step(0.54, pLocal.y) *
              (1.0 - step(0.97, pLocal.y)) *
              (1.0 - step(0.25, abs(pLocal.x)));
            float zonaCamiseta = step(0.96, pLocal.y) *
              (1.0 - step(1.48, pLocal.y)) *
              (1.0 - step(0.24, abs(pLocal.x)));
            float zonaManga = step(1.22, pLocal.y) *
              (1.0 - step(1.48, pLocal.y)) *
              step(0.24, abs(pLocal.x)) *
              (1.0 - step(0.34, abs(pLocal.x)));
            vec3 azulCamiseta = vec3(0.004, 0.095, 0.630);
            vec3 marinhoShorts = vec3(0.007, 0.012, 0.043);
            float ehAzul = step(0.25, c.b) * step(c.r * 3.0, c.b);
            float ehMarinho = step(0.015, c.b) * (1.0 - step(0.25, c.b)) *
                              step(c.r * 1.6, c.b);
            float riscoClaro = step(0.35, c.r) *
              (1.0 - step(0.35, abs(c.r - c.b))) *
              step(0.45, pLocal.y) * (1.0 - step(1.48, pLocal.y)) *
              (1.0 - step(0.34, abs(pLocal.x)));
            float sombraSuave = clamp(0.92 + c.b * 0.12, 0.92, 1.05);
            if (peleForte > 0.5) {
              diffuseColor.rgb = peleMembro > 0.5
                ? vec3(0.71, 0.39, 0.25) * tomPele
                : c * tomPele;
            } else if (zonaCamiseta > 0.5 || zonaManga > 0.5) {
              diffuseColor.rgb = azulCamiseta * sombraSuave;
            } else if (zonaShorts > 0.5) {
              diffuseColor.rgb = marinhoShorts * clamp(sombraSuave, 0.92, 1.0);
            } else if (peleMembro > 0.5) {
              diffuseColor.rgb = vec3(0.71, 0.39, 0.25) * tomPele;
            } else if (ehAzul > 0.5 || (riscoClaro > 0.5 && pLocal.y > 0.92)) {
              diffuseColor.rgb = azulCamiseta * sombraSuave;
            } else if (ehMarinho > 0.5 || riscoClaro > 0.5) {
              diffuseColor.rgb = marinhoShorts * clamp(sombraSuave, 0.92, 1.0);
            } else {
              diffuseColor.rgb = mix(c, c * tomPele, mascaraPele);
            }
            // Tênis dele por posição na pose base.
            // Laranja vivo no cabedal, laterais, calcanhar e biqueira;
            // branco só na sola fina e numa faixa estreita da entressola.
            float noPe = step(0.108, abs(pLocal.x)) *
                         (1.0 - step(0.272, abs(pLocal.x))) *
                         step(-0.135, pLocal.z) *
                         (1.0 - step(0.182, pLocal.z)) *
                         (1.0 - step(0.108, pLocal.y));
            if (noPe > 0.5) {
              vec3 laranja = vec3(1.0, 0.30, 0.025);
              vec3 laranjaEscuro = vec3(0.62, 0.10, 0.008);
              vec3 branco = vec3(0.90, 0.92, 0.94);
              vec3 tenis = mix(laranja, laranjaEscuro,
                smoothstep(0.070, 0.108, pLocal.y) * 0.30 +
                (1.0 - smoothstep(-0.125, -0.070, pLocal.z)) * 0.28 +
                smoothstep(0.125, 0.175, pLocal.z) * 0.18);
              vec3 nLocal = normalize(vNormalLocal);
              // O pé descalço é baixo nos dedos/calcanhar: altura sozinha
              // pintava tudo de sola. A normal separa cabedal de sola.
              float cima = smoothstep(0.16, 0.42, nLocal.y);
              float calcanhar = smoothstep(0.22, 0.52, -nLocal.z) *
                                step(0.013, pLocal.y);
              float lateralSuperior = smoothstep(0.35, 0.65, abs(nLocal.x)) *
                                      smoothstep(0.027, 0.036, pLocal.y);
              float biqueira = smoothstep(0.22, 0.52, nLocal.z) *
                               step(0.075, pLocal.z) * step(0.011, pLocal.y);
              float cabedal = max(max(cima, calcanhar),
                                  max(lateralSuperior, biqueira));
              // listras v4: antes o padrao era branco e so o cabedal
              // virava laranja — pe levantado mostrava a sola inteira
              // branca, parecendo tenis branco. Agora o padrao e
              // laranja; branco so nas faixas de sola/entressola abaixo.
              float faixaLateral = smoothstep(0.45, 0.75, abs(nLocal.x)) *
                smoothstep(0.040, 0.046, pLocal.y) *
                (1.0 - smoothstep(0.054, 0.062, pLocal.y)) *
                smoothstep(-0.080, -0.035, pLocal.z) *
                (1.0 - smoothstep(0.070, 0.115, pLocal.z));
              tenis = mix(tenis, branco, faixaLateral * 0.92);
              float cadarco = smoothstep(0.35, 0.65, nLocal.y) *
                step(0.012, pLocal.z) * (1.0 - step(0.128, pLocal.z)) *
                step(0.58, fract(pLocal.z * 52.0));
              tenis = mix(tenis, vec3(0.07, 0.030, 0.018), cadarco * 0.55);
              float entressola = smoothstep(0.016, 0.021, pLocal.y) *
                                 (1.0 - smoothstep(0.029, 0.035, pLocal.y)) *
                                 (1.0 - cabedal);
              tenis = mix(tenis, branco, entressola * 0.92);
              float sola = (1.0 - smoothstep(0.013, 0.019, pLocal.y)) *
                           (1.0 - cabedal);
              tenis = mix(tenis, branco, sola);
              diffuseColor.rgb = tenis;
            }
            diffuseColor.a = 1.0;` : `
            float mascaraPele =
              smoothstep(0.04, 0.12, c.r - c.g) *
              (1.0 - smoothstep(0.30, 0.45, c.r - c.g)) *
              smoothstep(0.01, 0.04, c.g - c.b) *
              (1.0 - smoothstep(0.16, 0.28, c.g - c.b));
            diffuseColor.rgb = mix(c, c * tomPele, mascaraPele);`}
          }`);
      atualizarTom(qual);
    };
  }
  function atualizarTom(qual) {
    const uniform = uniformsTom[qual];
    if (!uniform) return;
    const alvo = new THREE.Color(TONS_PELE[tomPele].pele);
    const base = new THREE.Color(BASE_PELE[qual]);
    uniform.value.set(alvo.r / base.r, alvo.g / base.g, alvo.b / base.b);
  }
  function atualizarTomHomem() { atualizarTom('homem'); }
  function atualizarTomMulher() { atualizarTom('mulher'); }
  // Animação ORIGINAL intacta nos dois personagens. A rodada anterior
  // encurtava a passada mexendo nos quaternions de coxa/joelho
  // (0,55/0,65) e o Carlos viu o personagem mancando — revertido.
  // A animação run de origem é de tiro: ciclo de 0,625 s = 192
  // passos/min, pé em apoio a ~4,66 m/s (homem) / ~4,49 m/s (mulher),
  // passada longa de velocista. Casar o chão a 2,5 m/s (9 km/h) sem
  // deformar a passada exigiria timeScale ~0,54 = câmera lenta
  // (~104 passos/min), que foi a queixa original. Priorizamos
  // naturalidade: relógio levemente desacelerado pra cadência viva de
  // corrida leve e chão casado com a velocidade do pé em apoio, sem
  // deslize e sem mancar:
  //   homem run:  timeScale 0,86 -> ~165 passos/min, apoio/chão ~4,0 m/s
  //   mulher run: timeScale 0,88 -> ~169 passos/min, apoio/chão ~3,95 m/s
  //   homem walk: timeScale 1,14 -> ~137 passos/min, apoio/chão 1,667 m/s (6 km/h)
  //   mulher walk: timeScale 1,18 -> ~142 passos/min, apoio/chão 1,667 m/s (6 km/h)
  // O HUD continua marcando a fase do treino (6/9 km/h); o cenário
  // rola na velocidade que a passada original pede pra não deslizar.
  const CADENCIA = {
    homem: { walk: 1.14, run: 0.86 },
    mulher: { walk: 1.18, run: 0.88 }
  };
  const VELOCIDADE_CHAO = {
    homem: { walk: 6 / 3.6, run: 4.0 },
    mulher: { walk: 6 / 3.6, run: 3.95 }
  };
  function carregarMulher() {
    if (personagens.mulher || carregandoMulher) return;
    carregandoMulher = true;
    if (opcoes.onProgresso) opcoes.onProgresso(0);
    loader.load('../modelo3d/assets/female-athlete-web.glb?v=2', (gltf) => {
      carregandoMulher = false;
      const modeloMulher = gltf.scene;
      // na animação dela os pés ficam ~2-4 cm acima do chão; desce um fio
      modeloMulher.position.set(X_PERSONAGEM, -0.025, 0); // faixa livre dele, longe da contramão
      modeloMulher.traverse((o) => {
        if (o.isMesh || o.isSkinnedMesh) {
          prepararMaterialPele(o.material, 'mulher');
          aplicarTexturaPersonagem(o.material, 'mulher');
          o.castShadow = true; o.frustumCulled = false;
        }
      });
      scene.add(modeloMulher);
      const ossosMulher = {};
      modeloMulher.traverse((o) => { if (o.isBone) ossosMulher[o.name] = o; });
      const mixerMulher = new THREE.AnimationMixer(modeloMulher);
      const acoesMulher = {};
      for (const clip of gltf.animations)
        acoesMulher[clip.name] = mixerMulher.clipAction(clip);
      personagens.mulher = {
        modelo: modeloMulher, mixer: mixerMulher,
        acoes: acoesMulher, ossos: ossosMulher
      };
      atualizarBotoesPersonalizacao();
      if (personagemMulher) ativarPersonagem('mulher');
      else modeloMulher.visible = false;
      precisaQuadro = true;
    if (opcoes.onPronto) opcoes.onPronto();
    }, (p) => {
      if (p.total > 0 && opcoes.onProgresso) opcoes.onProgresso(p.loaded / p.total);
    }, (erro) => {
      carregandoMulher = false;
      console.error(erro);
      if (opcoes.onErro) opcoes.onErro(erro);
    });
  }

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load('../modelo3d/assets/man-base-web.glb?v=4', (gltf) => {
    const modeloHomem = gltf.scene;
    modeloHomem.position.x = X_PERSONAGEM; // faixa livre dele, câmera atrás estilo GTA
    modeloHomem.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        prepararMaterialPele(o.material, 'homem');
        aplicarTexturaPersonagem(o.material, 'homem');
        o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
      }
    });
    scene.add(modeloHomem);
    const ossosHomem = {};
    modeloHomem.traverse((o) => { if (o.isBone) ossosHomem[o.name] = o; });
    const mixerHomem = new THREE.AnimationMixer(modeloHomem);
    const acoesHomem = {};
    for (const clip of gltf.animations)
      acoesHomem[clip.name] = mixerHomem.clipAction(clip);
    personagens.homem = {
      modelo: modeloHomem, mixer: mixerHomem,
      acoes: acoesHomem, ossos: ossosHomem
    };
    if (personagemMulher && personagens.mulher) {
      modeloHomem.visible = false; // ela já está em cena; não rouba o foco
    } else {
      ativarPersonagem('homem');
      definirRitmo(modo, kmh);
    }
    if (opcoes.onPronto) opcoes.onPronto();
  }, (p) => {
    if (p.total > 0 && opcoes.onProgresso) opcoes.onProgresso(p.loaded / p.total);
  }, (erro) => {
    console.error(erro);
    if (opcoes.onErro) opcoes.onErro(erro);
  });
  if (personagemMulher) carregarMulher();

  // ---------- ritmo sincronizado com o treino real ----------
  // Aquecimento/recuperacao = walk na velocidade configurada; tiro =
  // run na velocidade configurada. A cadencia viva do prototipo (base
  // 6 km/h walk, 9 km/h run) escala proporcional ao km/h configurado,
  // e o chao acompanha na mesma proporcao: sem mancar, sem deslizar.
  // nasce pausado: personagem e cenario parados ate o treino comecar
  // (pedido do Carlos; igual aos videos, que so rodam com treino rodando)
  let modo = 'walk', kmh = 6, pausado = true;
  let fatorRitmo = 1;
  let poseCongelada = false;
  let transicaoPausada = 0; // crossfade walk<->run mesmo parado (modos-v1)
  // Frame congelado bonito pro estado parado: acao do modo atual parada
  // num ponto natural do ciclo, peso cheio, aplicada na hora com
  // update(0) — sem depender do loop (que nao avanca pausado).
  function congelarPoseNeutra() {
    if (poseCongelada || !mixer || !acoes[modo]) return;
    for (const nome in acoes) if (nome !== modo) acoes[nome].stop();
    const acao = acoes[modo];
    acao.reset().play();
    acao.time = acao.getClip().duration * 0.3;
    acao.setEffectiveWeight(1);
    mixer.update(0);
    aplicarPosturaPersonagem(0.018); if (modelo) modelo.rotation.z = 0;
    poseCongelada = true;
  }
  function definirRitmo(novoModo, novoKmh) {
    const anterior = acoes[modo];
    const trocou = novoModo !== modo;
    modo = novoModo; kmh = novoKmh;
    fatorRitmo = Math.max(0.55, Math.min(1.9, kmh / (modo === 'run' ? 9 : 6)));
    if (mixer && acoes[modo] && trocou) {
      // crossfade suave walk<->run (modos-v1: mudar a velocidade do
      // Continuo cruzando 7,5 km/h troca a animacao sem corte).
      // Parado, o loop avanca o mixer so durante a transicao.
      acoes[modo].reset().fadeIn(0.7).play();
      if (anterior && anterior !== acoes[modo]) anterior.fadeOut(0.7);
      poseCongelada = false;
      if (pausado) { transicaoPausada = 0.75; precisaQuadro = true; }
    }
  }

  // ---------- som ambiente 100% procedural (WebAudio, sem arquivos) ----------
  // Começa desligado: navegador só libera áudio após gesto do usuário.
  // Pássaros raros, brisa, respiração leve na corrida e carro
  // passando ao longe. Sem som de passada: não soava natural.
  let ctxAudio = null, masterAudio = null, bufferRuido = null, ganhoVento = null;
  let somLigado = false, timersSom = [];
  let tempoRespiracao = 0, inspirando = true; // sem som de passada (pedido do Carlos: não soava natural)

  function criarBufferRuido() {
    const dur = 2, taxa = ctxAudio.sampleRate;
    const buffer = ctxAudio.createBuffer(1, taxa * dur, taxa);
    const dados = buffer.getChannelData(0);
    let ultimo = 0;
    for (let i = 0; i < dados.length; i++) {
      const branco = Math.random() * 2 - 1;
      // leve coloração rosa/marrom: vento e asfalto sem chiado áspero
      ultimo = (ultimo + 0.035 * branco) / 1.035;
      dados[i] = (ultimo * 3.2 + branco * 0.28) * 0.72;
    }
    return buffer;
  }
  function fonteRuido() {
    const fonte = ctxAudio.createBufferSource();
    fonte.buffer = bufferRuido;
    fonte.loop = true;
    return fonte;
  }
  function panAudio(valor) {
    if (ctxAudio.createStereoPanner) {
      const pan = ctxAudio.createStereoPanner();
      pan.pan.value = valor;
      return pan;
    }
    return ctxAudio.createGain();
  }
  function agendarSom(fn, minMs, maxMs) {
    const id = setTimeout(() => {
      fn();
      if (somLigado) agendarSom(fn, minMs, maxMs);
    }, minMs + Math.random() * (maxMs - minMs));
    timersSom.push(id);
  }
  function somAtivo() {
    return somLigado && ctxAudio && ctxAudio.state === 'running' && !pausado && !document.hidden;
  }
  function cantarPassaro() {
    if (!somAtivo()) return;
    const agora = ctxAudio.currentTime + 0.03;
    // canto curto e distante: bem baixo, abafado e com um eco leve de rua
    const pan = panAudio((Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.35));
    const abafar = ctxAudio.createBiquadFilter();
    abafar.type = 'lowpass';
    abafar.frequency.value = 2600 + Math.random() * 700;
    abafar.Q.value = 0.4;
    abafar.connect(pan).connect(masterAudio);
    const eco = ctxAudio.createDelay(0.5);
    const realimentacao = ctxAudio.createGain();
    const ganhoEco = ctxAudio.createGain();
    eco.delayTime.value = 0.17;
    realimentacao.gain.value = 0.22;
    ganhoEco.gain.value = 0.18;
    abafar.connect(eco);
    eco.connect(realimentacao).connect(eco);
    eco.connect(ganhoEco).connect(pan);
    const notas = 2 + Math.floor(Math.random() * 2);
    const base = 2350 + Math.random() * 1200;
    let t = agora;
    for (let i = 0; i < notas; i++) {
      const osc = ctxAudio.createOscillator();
      const ganho = ctxAudio.createGain();
      const f0 = base * (0.92 + Math.random() * 0.22);
      const dur = 0.06 + Math.random() * 0.08;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * (1.1 + Math.random() * 0.22), t + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(f0 * (0.88 + Math.random() * 0.14), t + dur);
      ganho.gain.setValueAtTime(0.0001, t);
      ganho.gain.exponentialRampToValueAtTime(0.032 + Math.random() * 0.02, t + 0.02);
      ganho.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(ganho).connect(abafar);
      osc.start(t); osc.stop(t + dur + 0.03);
      t += dur + 0.05 + Math.random() * 0.08;
    }
  }
  function passarCarro() {
    if (!somAtivo()) return;
    const agora = ctxAudio.currentTime + 0.05;
    const dur = 3.6 + Math.random() * 1.2;
    const pan = panAudio(0.75); // faixa ao lado, à direita de quem corre
    pan.pan.linearRampToValueAtTime(0.25, agora + dur);
    pan.connect(masterAudio);

    const ruido = fonteRuido();
    const filtro = ctxAudio.createBiquadFilter();
    const ganho = ctxAudio.createGain();
    filtro.type = 'bandpass'; filtro.Q.value = 0.75;
    filtro.frequency.setValueAtTime(280, agora);
    filtro.frequency.exponentialRampToValueAtTime(820, agora + dur * 0.48);
    filtro.frequency.exponentialRampToValueAtTime(240, agora + dur);
    ganho.gain.setValueAtTime(0.0001, agora);
    ganho.gain.exponentialRampToValueAtTime(0.16, agora + dur * 0.46);
    ganho.gain.exponentialRampToValueAtTime(0.0001, agora + dur);
    ruido.connect(filtro).connect(ganho).connect(pan);
    ruido.start(agora); ruido.stop(agora + dur + 0.05);

    const motor = ctxAudio.createOscillator();
    const ganhoMotor = ctxAudio.createGain();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(52, agora);
    motor.frequency.linearRampToValueAtTime(76, agora + dur * 0.48);
    motor.frequency.linearRampToValueAtTime(48, agora + dur);
    ganhoMotor.gain.setValueAtTime(0.0001, agora);
    ganhoMotor.gain.exponentialRampToValueAtTime(0.025, agora + dur * 0.46);
    ganhoMotor.gain.exponentialRampToValueAtTime(0.0001, agora + dur);
    motor.connect(ganhoMotor).connect(pan);
    motor.start(agora); motor.stop(agora + dur + 0.05);
  }
  function respirar() {
    if (!somAtivo() || modo !== 'run') return;
    const agora = ctxAudio.currentTime;
    const dur = inspirando ? 0.52 : 0.68;
    const ruido = fonteRuido();
    const filtro = ctxAudio.createBiquadFilter();
    const ganho = ctxAudio.createGain();
    filtro.type = 'bandpass';
    filtro.frequency.setValueAtTime(inspirando ? 620 : 430, agora);
    filtro.frequency.linearRampToValueAtTime(inspirando ? 880 : 340, agora + dur);
    filtro.Q.value = 0.65;
    ganho.gain.setValueAtTime(0.0001, agora);
    ganho.gain.exponentialRampToValueAtTime(inspirando ? 0.055 : 0.045, agora + dur * 0.42);
    ganho.gain.exponentialRampToValueAtTime(0.0001, agora + dur);
    ruido.connect(filtro).connect(ganho).connect(masterAudio);
    ruido.start(agora, Math.random() * 1.4); ruido.stop(agora + dur + 0.03);
    inspirando = !inspirando;
  }
  function atualizarSom(dt) {
    if (!somAtivo()) return;
    if (ganhoVento) {
      const alvoVento = modo === 'run' ? 0.16 : 0.11;
      ganhoVento.gain.setTargetAtTime(alvoVento, ctxAudio.currentTime, 0.7);
    }
    if (modo === 'run') {
      tempoRespiracao -= dt;
      if (tempoRespiracao <= 0) {
        respirar();
        tempoRespiracao = inspirando ? 0.58 : 0.74;
      }
    } else {
      tempoRespiracao = 0.25;
      inspirando = true;
    }
  }
  function iniciarAudio() {
    if (ctxAudio) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctxAudio = new AudioCtx();
    const compressor = ctxAudio.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;
    compressor.connect(ctxAudio.destination);
    masterAudio = ctxAudio.createGain();
    masterAudio.gain.value = 1.0;
    masterAudio.connect(compressor);
    bufferRuido = criarBufferRuido();

    // brisa contínua: ruído filtrado respirando com LFO lento
    const vento = fonteRuido();
    const filtroVento = ctxAudio.createBiquadFilter();
    ganhoVento = ctxAudio.createGain();
    filtroVento.type = 'lowpass';
    filtroVento.frequency.value = 420;
    filtroVento.Q.value = 0.45;
    ganhoVento.gain.value = 0.11;
    vento.connect(filtroVento).connect(ganhoVento).connect(masterAudio);
    vento.start();

    const lfoGanho = ctxAudio.createOscillator();
    const escalaLfoGanho = ctxAudio.createGain();
    lfoGanho.frequency.value = 0.073;
    escalaLfoGanho.gain.value = 0.035;
    lfoGanho.connect(escalaLfoGanho).connect(ganhoVento.gain);
    lfoGanho.start();

    const lfoFiltro = ctxAudio.createOscillator();
    const escalaLfoFiltro = ctxAudio.createGain();
    lfoFiltro.frequency.value = 0.051;
    escalaLfoFiltro.gain.value = 130;
    lfoFiltro.connect(escalaLfoFiltro).connect(filtroVento.frequency);
    lfoFiltro.start();
  }
  function sincronizarAudio() {
    if (!ctxAudio) return;
    if (somLigado && !pausado && !document.hidden) ctxAudio.resume();
    else ctxAudio.suspend();
  }
  function somConfirmacao() {
    // dois toques suaves: ele ouve na hora que ligou
    if (!ctxAudio || ctxAudio.state !== 'running') return;
    const agora = ctxAudio.currentTime + 0.02;
    [880, 1318].forEach((freq, i) => {
      const osc = ctxAudio.createOscillator();
      const ganho = ctxAudio.createGain();
      const t = agora + i * 0.14;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      ganho.gain.setValueAtTime(0.0001, t);
      ganho.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      ganho.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(ganho).connect(masterAudio);
      osc.start(t); osc.stop(t + 0.26);
    });
  }
  async function definirSom(ligado) {
    if (ligado === somLigado && ctxAudio) { sincronizarAudio(); return somLigado; }
    somLigado = ligado;
    if (!ligado) {
      timersSom.forEach(clearTimeout);
      timersSom = [];
      sincronizarAudio();
      return false;
    }
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      iniciarAudio(); // criado dentro do gesto: exigencia do Safari/iPhone
      if (!ctxAudio) throw new Error('sem AudioContext');
      const destravar = ctxAudio.createBufferSource();
      destravar.buffer = ctxAudio.createBuffer(1, 1, ctxAudio.sampleRate);
      destravar.connect(ctxAudio.destination);
      destravar.start(0);
      await ctxAudio.resume();
      sincronizarAudio();
      if (ctxAudio.state !== 'running') throw new Error('contexto ' + ctxAudio.state);
      // passaro raro e distante, bem espacado (pedido do Carlos)
      agendarSom(cantarPassaro, 20000, 45000);
      return true;
    } catch (erro) {
      somLigado = false;
      console.warn('Som ambiente indisponivel:', erro);
      return false;
    }
  }
  document.addEventListener('visibilitychange', sincronizarAudio);

  // ---------- câmera orbitável simples, com balanço leve ----------
  let azimute = Math.PI - 0.06, polar = 1.32, distancia = 7.4, alvoAzimute = Math.PI - 0.06;
  let alvoPolar = 1.32, alvoDistancia = 7.4;
  // alvo no personagem (z=0): com a mira antiga (z=1,25 + olhar 8 m a
  // frente) os pes caiam a ~91% da altura do cartao, atras dos controles
  const alvo = new THREE.Vector3(X_PERSONAGEM, 0.95, 0.3);
  const VISTAS = {
    atras:  { azimute: Math.PI - 0.06, polar: 1.32, distancia: 7.4 },
    lado:   { azimute: Math.PI / 2,    polar: 1.24, distancia: 5.1 },
    frente: { azimute: 0,              polar: 1.22, distancia: 5.5 }
  };
  let arrastando = null, pinca = null;
  const el = renderer.domElement;
  el.style.touchAction = 'pan-y';
  // giro-suave-v1: o arrasto so move o ALVO; quem move a camera e o
  // loop, com suavizacao por tempo (ver animar). Antes o pointermove
  // gravava azimute = alvoAzimute direto, anulando a suavizacao: a
  // camera andava no ritmo irregular dos eventos de toque do iOS e
  // o giro parecia engasgar, pior no sentido em que o halo do sol
  // entra na tela (fill-rate). Pointer capture + cancel evitam o
  // gesto morrer no meio; segundo dedo (pinca) nao gira a camera.
  el.addEventListener('pointerdown', (e) => {
    if (arrastando) return;
    arrastando = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { el.setPointerCapture(e.pointerId); } catch (erro) { /* iOS antigo */ }
  });
  addEventListener('pointermove', (e) => {
    if (!arrastando || e.pointerId !== arrastando.id) return;
    alvoAzimute -= (e.clientX - arrastando.x) * 0.008;
    alvoPolar = THREE.MathUtils.clamp(alvoPolar - (e.clientY - arrastando.y) * 0.005, 0.7, 1.45);
    arrastando = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  const soltarArrasto = (e) => {
    if (arrastando && e.pointerId === arrastando.id) arrastando = null;
  };
  addEventListener('pointerup', soltarArrasto);
  addEventListener('pointercancel', soltarArrasto);
  el.addEventListener('wheel', (e) => {
    distancia = alvoDistancia = THREE.MathUtils.clamp(distancia + e.deltaY * 0.01, 4, 13);
  }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX,
                           e.touches[0].clientY - e.touches[1].clientY);
      if (pinca) distancia = alvoDistancia = THREE.MathUtils.clamp(distancia * pinca / d, 4, 13);
      pinca = d;
    }
  }, { passive: true });
  el.addEventListener('touchend', () => { pinca = null; });

  function redimensionar() {
    precisaQuadro = true;
    camera.aspect = larguraPalco() / alturaPalco();
    ajustarFov();
    renderer.setSize(larguraPalco(), alturaPalco());
  }
  addEventListener('resize', redimensionar);
  if (window.ResizeObserver) new ResizeObserver(redimensionar).observe(palco);

  // Posiciona fitas, quarteirões e morros a partir da linha de centro.
  // Quarteirão é rígido (14 m) e gira pelo ângulo da rua no centro dele;
  // com raio >= 55 m as emendas ficam dentro dos vãos entre casas, e o
  // chão (fitas) é contínuo, sem emenda visível.
  function atualizarCenario() {
    atualizarLinhaDeCentro();
    atualizarFitas();
    for (const grupo of passantes) {
      let sRel = grupo.userData.estacao - distanciaPercorrida;
      while (sRel < -21) { // recicla pra frente, na mesma ordem
        grupo.userData.estacao += CICLO;
        sRel += CICLO;
        if (grupo.userData.faixaPedestre)
          grupo.userData.faixaPedestre.visible =
            Math.abs(curvaturaEm(grupo.userData.estacao - 6.2)) < 0.0015;
      }
      const ponto = pontoRota(sRel, 0);
      grupo.position.set(ponto.x, sRel * gradeVisual(), ponto.z);
      grupo.rotation.order = 'YXZ'; // guinada da curva, depois o pitch da ladeira
      grupo.rotation.y = ponto.theta;
      grupo.rotation.x = -Math.atan(gradeVisual());
    }
    const fundo = pontoRota(128, 0);
    grupoMorros.position.set(fundo.x, 128 * gradeVisual() * 0.55, fundo.z);
    grupoMorros.rotation.y = fundo.theta;
  }
  atualizarCenario();
  for (const grupo of passantes)
    if (grupo.userData.faixaPedestre)
      grupo.userData.faixaPedestre.visible =
        Math.abs(curvaturaEm(grupo.userData.estacao - 6.2)) < 0.0015;

  // ---------- loop ----------
  const relogio = new THREE.Clock();
  let ativo = true, rafId = null;
  // Pausado (antes do treino, pausa, concluido) o quadro e estatico:
  // renderizar 60x/s a toa gastava bateria/GPU e competia com a
  // borda pulsante. So redesenha quando algo muda (camera, troca de
  // personagem/tom, resize, modelo carregado) — ver precisaQuadro.
  // Adaptativo de resolucao: mede o FPS real em janelas de 2 s.
  // Abaixo de ~55 fps sustentado desce um degrau; estavel perto de
  // 60 por 4 janelas seguidas (~8 s) sobe um degrau (teto 2,0).
  let quadrosJanela = 0, tempoJanela = 0, janelasEstaveis = 0, tempoRodando = 0;
  let quadrosRenderizados = 0; // alterna a atualizacao do mapa de sombra
  let dtAcumulado = 0; // teto de 60 fps (tela de 120 Hz renderiza quadro sim, nao)
  let tempoTotal = 0, inclinacao = 0, inclinacaoCurva = 0, escalaTempo = personagemMulher ? CADENCIA.mulher.walk : CADENCIA.homem.walk, fovAtual = 62, velocidadeAtual = 6 / 3.6;
  function animar() {
    rafId = null;
    if (!ativo || document.hidden) return;
    rafId = requestAnimationFrame(animar);
    dtAcumulado += relogio.getDelta();
    // 60 fps com tolerancia de 1,5 ms: numa tela de 60 Hz todo tick
    // renderiza (sem pular pra 30 por jitter); numa de 120 Hz,
    // renderiza um tick sim, um nao.
    if (!pausado && dtAcumulado < 1 / 60 - 0.0015) return;
    const dt = Math.min(dtAcumulado, 0.05);
    dtAcumulado = 0;
    if (pausado && transicaoPausada > 0 && mixer) {
      // so a transicao de animacao anda parado; cenario segue congelado
      transicaoPausada -= dt;
      escalaTempo += (CADENCIA[personagemAtivo][modo] * fatorRitmo - escalaTempo) *
        Math.min(1, dt * 2.0);
      mixer.timeScale = escalaTempo;
      mixer.update(dt);
      aplicarPosturaPersonagem(0.018 + (modo === 'run' ? 0.06 : 0));
      precisaQuadro = true;
    }
    if (!pausado) {
      tempoTotal += dt;
      // Chão casado com o pé em apoio da animação original (ver
      // CADENCIA/VELOCIDADE_CHAO): sem deslize e sem deformar a passada.
      const alvoVelocidade = VELOCIDADE_CHAO[personagemAtivo][modo] * fatorRitmo;
      velocidadeAtual += (alvoVelocidade - velocidadeAtual) * Math.min(1, dt * 2.0);
      const velocidade = velocidadeAtual;
      distanciaPercorrida += velocidade * dt;
      atualizarCenario();
      atualizarTransito(dt, velocidade);
      for (const nuvem of nuvens) {
        nuvem.position.z -= velocidade * dt * 0.25;
        nuvem.position.x += dt * 0.35; // deriva lateral lenta
        if (nuvem.position.z < -25) nuvem.position.z += 120;
        if (nuvem.position.x > 42) nuvem.position.x = -42;
      }
      // pássaros atravessando e batendo asa
      for (const passaro of passaros) {
        passaro.position.x += dt * 2.6;
        passaro.position.z -= velocidade * dt * 0.35;
        if (passaro.position.x > 46) { passaro.position.x = -46; passaro.position.z = 30 + Math.random() * 60; }
        const batida = Math.sin(tempoTotal * 9 + passaro.userData.fase) * 0.75;
        // roll em torno do eixo longitudinal (x): sinais opostos por lado
        // fazem as duas pontas subirem/descerem juntas, raiz fixa no corpo
        for (const pivo of passaro.userData.asas)
          pivo.rotation.x = -pivo.userData.lado * (0.15 + batida);
      }
      if (mixer) {
        // timeScale e inclinação do corpo suaves na troca de ritmo
        escalaTempo += (CADENCIA[personagemAtivo][modo] * fatorRitmo - escalaTempo) * Math.min(1, dt * 2.0);
        mixer.timeScale = escalaTempo;
        mixer.update(dt);
      }
      atualizarSom(dt);
      inclinacao += ((modo === 'run' ? 0.105 : 0.018) - inclinacao) * Math.min(1, dt * 2.4);
      // inclina o corpo pra dentro da virada, proporcional à curvatura
      // e ao quadrado da velocidade (exagerado um fio pra ler na tela)
      const alvoCurva = THREE.MathUtils.clamp(
        curvaturaAtual * velocidade * velocidade * 0.28, -0.11, 0.11);
      inclinacaoCurva += (alvoCurva - inclinacaoCurva) * Math.min(1, dt * 2.2);
      aplicarPosturaPersonagem(inclinacao);
      if (modelo) modelo.rotation.z = -inclinacaoCurva;
      const pulsoSombra = 1 + Math.sin(tempoTotal * (modo === 'run' ? 17.2 : 13.0)) * 0.05;
      sombraContato.scale.set(pulsoSombra, pulsoSombra, 1);
      sombraContato.material.opacity = modo === 'run' ? 0.82 : 0.95;
    }
    // Suavizacao exponencial por tempo (giro-suave-v1): mesma
    // resposta a 30/60/120 Hz e sem degrau quando o toque entrega
    // eventos agrupados. Constante alta = acompanha o dedo de
    // perto, so aparando o jitter entre eventos.
    // modos-v1: grade transiciona suave; parado tambem redesenha
    if (Math.abs(inclinacaoPctAlvo - inclinacaoPctAtual) > 0.01) {
      inclinacaoPctAtual += (inclinacaoPctAlvo - inclinacaoPctAtual) *
        (1 - Math.exp(-dt * 2.2));
      if (Math.abs(inclinacaoPctAlvo - inclinacaoPctAtual) <= 0.01)
        inclinacaoPctAtual = inclinacaoPctAlvo;
      atualizarCenario();
      precisaQuadro = true;
      aplicarPosturaPersonagem(0.018);
    }
    const suaviza = 1 - Math.exp(-dt * 16);
    azimute += (alvoAzimute - azimute) * suaviza;
    polar += (alvoPolar - polar) * suaviza;
    distancia += (alvoDistancia - distancia) * suaviza;
    const correndoAgora = modo === 'run' && !pausado;
    // FOV abre na corrida: sensação de velocidade estilo jogo
    const fovBase = larguraPalco() < alturaPalco() ? 62 : 50;
    fovAtual += ((fovBase + (correndoAgora ? 7 : 0)) - fovAtual) * Math.min(1, dt * 1.8);
    if (Math.abs(camera.fov - fovAtual) > 0.01) { camera.fov = fovAtual; camera.updateProjectionMatrix(); }
    // Adaptativo: FPS real em janelas de 2 s, so com treino rodando.
    // <55 fps sustentado desce um degrau de resolucao; >=58 fps por
    // 4 janelas seguidas sobe um degrau. Os primeiros 4 s rodando
    // sao aquecimento (carga do modelo/primeira curva) e nao contam.
    if (pausado) {
      quadrosJanela = 0; tempoJanela = 0; janelasEstaveis = 0;
    } else {
      tempoRodando += dt;
      quadrosJanela++; tempoJanela += dt;
      if (tempoJanela >= 2) {
        const fps = quadrosJanela / tempoJanela;
        quadrosJanela = 0; tempoJanela = 0;
        if (tempoRodando >= 4) {
          if (fps < 55) {
            mudarDegrauPixelRatio(-1);
            janelasEstaveis = 0;
          } else if (fps >= 58) {
            if (++janelasEstaveis >= 4) {
              mudarDegrauPixelRatio(1);
              janelasEstaveis = 0;
            }
          } else janelasEstaveis = 0;
        }
      }
    }
    const cameraMexendo = Math.abs(alvoAzimute - azimute) > 0.0005 ||
      Math.abs(alvoPolar - polar) > 0.0005 ||
      Math.abs(alvoDistancia - distancia) > 0.005 || !!arrastando;
    if (pausado && !precisaQuadro && !cameraMexendo) return;
    precisaQuadro = false;
    const balanco = pausado ? 0 : Math.sin(tempoTotal * (modo === 'run' ? 8.6 : 6.5)) *
      (modo === 'run' ? 0.055 : 0.03);
    const balancoLateral = pausado ? 0 : Math.sin(tempoTotal * (modo === 'run' ? 4.3 : 3.25)) * 0.05;
    const distEfetiva = distancia + (correndoAgora ? 0.45 : 0);
    camera.position.set(
      alvo.x + distEfetiva * Math.sin(polar) * Math.sin(azimute) + balancoLateral,
      alvo.y + distEfetiva * Math.cos(polar) + balanco,
      alvo.z + distEfetiva * Math.sin(polar) * Math.cos(azimute)
    );
    // ladeira-v2: girando pra frente/lado, a camera entrava no plano
    // inclinado do terreno (y = grade*z) e a fita de calcada/grama
    // atravessava a tela como uma laje solta (video do Carlos).
    // Levanta a camera so o bastante pra ficar acima do plano onde
    // ela esta; a linha camera->personagem fica acima da rua inteira.
    // Sem grade (plano) nao muda nada; giro suave intacto.
    const gradeCam = gradeVisual();
    if (gradeCam > 0 && camera.position.z > 0) {
      const alturaMinima = gradeCam * camera.position.z + 0.85;
      if (camera.position.y < alturaMinima) camera.position.y = alturaMinima;
    }
    // na vista de trás, o olhar acompanha a rua dobrando à frente;
    // de lado/frente, fica no personagem
    const pesoFrente = Math.pow(THREE.MathUtils.clamp(-Math.cos(azimute), 0, 1), 2);
    const adiante = pontoRota(8, X_PERSONAGEM);
    camera.lookAt(
      alvo.x + (adiante.x - alvo.x) * 0.3 * pesoFrente,
      alvo.y - 0.3 + balanco * 0.6 + gradeVisual() * 8 * 0.3 * pesoFrente,
      alvo.z + (adiante.z - alvo.z) * 0.3 * pesoFrente);
    // sombra dinamica em quadro sim, quadro nao (30 Hz a 60 fps):
    // metade do custo do mapa, sem perda visivel correndo. Pausado,
    // todo redesenho (raro) atualiza a sombra pra nao congelar errada.
    if (pausado || (quadrosRenderizados++ % 2 === 0))
      renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }
  document.addEventListener('visibilitychange', () => {
    sincronizarAudio();
    if (ativo && !document.hidden && rafId === null) { relogio.getDelta(); animar(); }
  });
  animar();

  // API pra Esteira: ritmo das fases reais, pausa, som unificado,
  // personagem/tom e liga/desliga do render (bateria).
  return {
    setRitmo: definirRitmo,
    // modos-v1: % de inclinacao da ladeira (0 volta ao plano)
    setInclinacao: (pct) => {
      inclinacaoPctAlvo = Math.max(0, Math.min(15, Number(pct) || 0));
      precisaQuadro = true;
    },
    // p=true congela personagem/cenario; reiniciarPose volta pra pose
    // neutra congelada (idle/contagem/concluido). Pausa no meio do
    // treino congela onde esta, sem reiniciar a pose.
    setPausado: (p, reiniciarPose) => {
      pausado = !!p;
      precisaQuadro = true;
      if (!pausado) poseCongelada = false;
      else if (reiniciarPose) congelarPoseNeutra();
      sincronizarAudio();
    },
    setSom: definirSom,
    setAtivo: (a) => {
      ativo = !!a;
      if (ativo && !document.hidden && rafId === null) { relogio.getDelta(); animar(); }
      if (!ativo && somLigado) { /* som segue a regra do treino; quem desliga e a Esteira */ }
      redimensionar();
    },
    setPersonagem: (qual) => {
      personagemMulher = qual === 'mulher';
      salvarPreferencia('esteira:rua3d:personagem', personagemMulher ? 'mulher' : 'homem');
      aplicarPersonalizacao();
    },
    setTom: (tom) => {
      tomPele = Math.max(2, Math.min(4, Number(tom) || 2));
      salvarPreferencia('esteira:rua3d:tom', String(tomPele));
      aplicarPersonalizacao();
    },
    personagem: () => personagemMulher ? 'mulher' : 'homem',
    tom: () => tomPele,
    redimensionar
  };
}
