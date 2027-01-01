/* =====================================
   METADADOS CALIBRADOS DOS MAPAS OFICIAIS
   The Walking Dead Universe RPG — Registro de Viagem
===================================== */

window.TWDViagem = window.TWDViagem || {};

window.TWDViagem.COLUNAS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P"];
window.TWDViagem.LINHAS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

window.TWDViagem.TERRENOS = [
    "Área Populada",
    "Floresta",
    "Estrada",
    "Rio",
    "Lago",
    "Montanha / Misto",
    "Outro"
];

window.TWDViagem.NIVEIS_AMEACA = {
    0: { rotulo: "0 — Seguro", classe: "ameaca-0" },
    1: { rotulo: "1 — Muito Baixa", classe: "ameaca-1" },
    2: { rotulo: "2 — Baixa", classe: "ameaca-2" },
    3: { rotulo: "3 — Moderada", classe: "ameaca-3" },
    4: { rotulo: "4 — Alta", classe: "ameaca-4" },
    5: { rotulo: "5 — Muito Alta", classe: "ameaca-5" },
    6: { rotulo: "6 — Horda / Crítica", classe: "ameaca-6" }
};

window.TWDViagem.MAPAS = {

    virginia: {
        id: "virginia",
        nome: "South West Virginia",
        arquivo: "assets/imagens/mapa-virginia.jpg",
        largura: 2800,
        altura: 2168,
        margens: { top: 1.561, right: 1.292, bottom: 1.615, left: 1.333 },
        pesosColunas: [93, 153.36, 153.36, 153.36, 153.36, 153.36, 153.36, 153.36, 153.36, 153.36, 153.36, 153.36, 153.36, 153.36, 153.36, 97],
        pesosLinhas: [129, 153.3, 153.3, 153.3, 153.3, 153.3, 153.3, 153.3, 153.3, 153.3, 153.3, 137],
        locais: {
            "A1": { nome: "Hillsdale", terreno: "Montanha / Misto" },
            "A2": { nome: "Gap Mills", terreno: "Montanha / Misto" },
            "A6": { nome: "Newport", terreno: "Estrada" },
            "A7": { nome: "Blacksburg / Merrimac", terreno: "Área Populada" },
            "A9": { nome: "Riner", terreno: "Estrada" },
            "B8": { nome: "Christiansburg", terreno: "Área Populada" },
            "B9": { nome: "Pilot", terreno: "Estrada" },
            "C1": { nome: "Sweet Springs", terreno: "Montanha / Misto" },
            "C2": { nome: "Paint Bank", terreno: "Floresta" },
            "C7": { nome: "Elliston / Shawsville / Lafayette", terreno: "Estrada" },
            "C8": { nome: "Alleghany Springs", terreno: "Montanha / Misto" },
            "C9": { nome: "Check", terreno: "Estrada" },
            "D1": { nome: "Jordan Mines", terreno: "Floresta" },
            "D3": { nome: "New Castle", terreno: "Floresta" },
            "D6": { nome: "Glenvar", terreno: "Estrada" },
            "D7": { nome: "Bent Mountain", terreno: "Montanha / Misto" },
            "D8": { nome: "Copper Hill", terreno: "Estrada" },
            "D12": { nome: "Fairy Stone State Park", terreno: "Floresta" },
            "E2": { nome: "Oriskany / Craig Creek", terreno: "Rio" },
            "E3": { nome: "Lone Star", terreno: "Floresta" },
            "E5": { nome: "Catawba / Hanging Rock", terreno: "Montanha / Misto" },
            "E6": { nome: "Salem", terreno: "Área Populada" },
            "E9": { nome: "Callaway", terreno: "Estrada" },
            "E10": { nome: "Ferrum", terreno: "Estrada" },
            "E12": { nome: "Philpott / Henry", terreno: "Lago" },
            "F3": { nome: "Fincastle", terreno: "Estrada" },
            "F4": { nome: "Troutville / Carvins Cove Reservoir", terreno: "Lago" },
            "F5": { nome: "Hollins / Cloverdale", terreno: "Área Populada" },
            "F6": { nome: "Roanoke / Vinton", terreno: "Área Populada" },
            "F7": { nome: "Cave Spring / Starkey", terreno: "Área Populada" },
            "F8": { nome: "Boones Mill / Wirtz", terreno: "Estrada" },
            "F9": { nome: "Rocky Mount", terreno: "Área Populada" },
            "F10": { nome: "Henry Fork", terreno: "Estrada" },
            "G1": { nome: "Eagle Rock", terreno: "Rio" },
            "G3": { nome: "Lithiad / Springwood", terreno: "Rio" },
            "G6": { nome: "Roanoke River", terreno: "Rio" },
            "G9": { nome: "Redwood", terreno: "Estrada" },
            "H3": { nome: "Buchanan / James River", terreno: "Rio" },
            "H8": { nome: "Westlake Corner / North Shore (Smith Mountain Lake)", terreno: "Lago" },
            "H9": { nome: "Union Hall / Smith Mountain Lake", terreno: "Lago" },
            "I1": { nome: "Natural Bridge", terreno: "Montanha / Misto" },
            "I2": { nome: "Alpine / Arcadia", terreno: "Rio" },
            "I10": { nome: "Penhook", terreno: "Lago" },
            "J1": { nome: "Glasgow", terreno: "Rio" },
            "J3": { nome: "Sedalia", terreno: "Montanha / Misto" },
            "J5": { nome: "Bedford", terreno: "Área Populada" },
            "J10": { nome: "Pittsville", terreno: "Estrada" },
            "J11": { nome: "Climax", terreno: "Estrada" },
            "J12": { nome: "Callands", terreno: "Estrada" },
            "K2": { nome: "Snowden / Blue Ridge Mountains", terreno: "Montanha / Misto" },
            "K3": { nome: "Big Island / Coleman Falls", terreno: "Rio" },
            "K10": { nome: "Gretna", terreno: "Estrada" },
            "K11": { nome: "Galveston", terreno: "Estrada" },
            "K12": { nome: "Chatham / Tightsqueeze", terreno: "Área Populada" },
            "L5": { nome: "Forest / Timberlake / New London", terreno: "Área Populada" },
            "L8": { nome: "Altavista / Hurt", terreno: "Área Populada" },
            "L9": { nome: "Motley", terreno: "Estrada" },
            "L10": { nome: "Greenfield", terreno: "Estrada" },
            "M3": { nome: "Elon / Monroe", terreno: "Estrada" },
            "M4": { nome: "Lynchburg / Madison Heights", terreno: "Área Populada" },
            "M6": { nome: "Rustburg", terreno: "Estrada" },
            "M9": { nome: "Hill Grove / Staunton River", terreno: "Rio" },
            "M10": { nome: "Mt Airy", terreno: "Estrada" },
            "M12": { nome: "Java", terreno: "Estrada" },
            "N2": { nome: "Amherst / Sweet Briar", terreno: "Área Populada" },
            "N5": { nome: "Concord / Stonewall", terreno: "Estrada" },
            "N8": { nome: "Gladys", terreno: "Estrada" },
            "N10": { nome: "Republican Grove", terreno: "Estrada" },
            "O1": { nome: "Clifford / Tye River", terreno: "Rio" },
            "O8": { nome: "Naruna", terreno: "Estrada" },
            "O9": { nome: "Brookneal / Staunton River", terreno: "Rio" },
            "O10": { nome: "Nathalie", terreno: "Estrada" },
            "P10": { nome: "Lenning", terreno: "Estrada" },
            "P11": { nome: "Crystal Hill", terreno: "Estrada" }
        }
    },

    georgia: {
        id: "georgia",
        nome: "North East Georgia",
        arquivo: "assets/imagens/mapa-georgia.jpg",
        largura: 2800,
        altura: 2168,
        margens: { top: 1.561, right: 1.292, bottom: 1.615, left: 1.333 },
        pesosColunas: [90, 154, 154, 154, 154, 154, 154, 154, 154, 154, 154, 154, 154, 154, 154, 91],
        pesosLinhas: [126, 154, 154, 154, 154, 154, 154, 154, 154, 154, 154, 133],
        locais: {
            "A3": { nome: "Ellijay / New Hope", terreno: "Área Populada" },
            "A5": { nome: "White Stone / Talking Rock", terreno: "Montanha / Misto" },
            "A10": { nome: "Woodstock / Noonday", terreno: "Área Populada" },
            "A11": { nome: "Sandy Plains / East Cobb", terreno: "Área Populada" },
            "A12": { nome: "Powers Park", terreno: "Área Populada" },
            "B2": { nome: "Cherry Log / White Path", terreno: "Montanha / Misto" },
            "B4": { nome: "Yukon", terreno: "Montanha / Misto" },
            "B6": { nome: "Jasper / Maeble Hill", terreno: "Área Populada" },
            "B7": { nome: "Nelson / Ball Ground", terreno: "Área Populada" },
            "B8": { nome: "Canton / Macedonia", terreno: "Área Populada" },
            "B9": { nome: "Holly Springs / Avery", terreno: "Área Populada" },
            "B10": { nome: "Tomahawk / Mountain Park / Milton", terreno: "Área Populada" },
            "B11": { nome: "Westfield", terreno: "Área Populada" },
            "B12": { nome: "Sandy Springs / Dunwoody", terreno: "Área Populada" },
            "C1": { nome: "Mineral Bluff / Blue Ridge", terreno: "Montanha / Misto" },
            "C3": { nome: "Rich Mountain Wilderness / Aska", terreno: "Floresta" },
            "C5": { nome: "Amicalola / Afton", terreno: "Floresta" },
            "C6": { nome: "Big Canoe", terreno: "Montanha / Misto" },
            "C10": { nome: "Alpharetta / Big Creek", terreno: "Área Populada" },
            "C11": { nome: "Roswell", terreno: "Área Populada" },
            "C12": { nome: "Atlanta (Norte) / Doraville", terreno: "Área Populada" },
            "D1": { nome: "Morganton / Blue Ridge Lake", terreno: "Lago" },
            "D3": { nome: "Newport / Toccoa River", terreno: "Rio" },
            "D6": { nome: "Juno", terreno: "Floresta" },
            "D7": { nome: "Dawson Forest / Silver City", terreno: "Floresta" },
            "D11": { nome: "Johns Creek / Duluth / Berkeley Lake", terreno: "Área Populada" },
            "D12": { nome: "Norcross", terreno: "Área Populada" },
            "E3": { nome: "Chattahoochee-Oconee National Forests", terreno: "Floresta" },
            "E6": { nome: "Dawsonville / Auraria", terreno: "Área Populada" },
            "E8": { nome: "Coal Mountain / Matt", terreno: "Estrada" },
            "E9": { nome: "Cumming", terreno: "Área Populada" },
            "E10": { nome: "Suwanee / Sugar Hill", terreno: "Área Populada" },
            "E11": { nome: "Ridgewood / Allendale", terreno: "Área Populada" },
            "F1": { nome: "Blairsville", terreno: "Montanha / Misto" },
            "F2": { nome: "Owltown", terreno: "Montanha / Misto" },
            "F3": { nome: "Suches", terreno: "Floresta" },
            "F5": { nome: "Dahlonega / Garland", terreno: "Área Populada" },
            "F8": { nome: "Chestatee / Sprindale", terreno: "Lago" },
            "F9": { nome: "Lake Lanier / Flowery Branch", terreno: "Lago" },
            "F10": { nome: "Buford / Rest Haven / Lake Forest", terreno: "Área Populada" },
            "F12": { nome: "Lawrenceville", terreno: "Área Populada" },
            "G7": { nome: "White / Woodlake", terreno: "Lago" },
            "G8": { nome: "Gainesville / Oakwood / McEver", terreno: "Área Populada" },
            "G11": { nome: "Dacula / Auburn / Carl", terreno: "Área Populada" },
            "H3": { nome: "Helen / Smithgall Woods State Park", terreno: "Floresta" },
            "H4": { nome: "Cleveland / Yonah", terreno: "Montanha / Misto" },
            "H6": { nome: "Clermont / Whitmire", terreno: "Estrada" },
            "H7": { nome: "White Sulphur Springs / Chattahoochee River", terreno: "Rio" },
            "H9": { nome: "Belmont / Talmo / Pendergrass", terreno: "Estrada" },
            "H10": { nome: "Braselton / Hoschton", terreno: "Área Populada" },
            "H11": { nome: "Winder / Russel", terreno: "Área Populada" },
            "I3": { nome: "Sautee Nacoochee", terreno: "Montanha / Misto" },
            "I5": { nome: "Mossy Creek", terreno: "Estrada" },
            "I7": { nome: "Lula / Gillsville", terreno: "Estrada" },
            "I12": { nome: "Bethlehem / Bold Springs", terreno: "Estrada" },
            "J2": { nome: "Lake Burton", terreno: "Lago" },
            "J4": { nome: "Clarkesville / Demorest", terreno: "Área Populada" },
            "J5": { nome: "Cornelia / Baldwin / Alto / Raoul", terreno: "Área Populada" },
            "J8": { nome: "Maysville", terreno: "Estrada" },
            "J10": { nome: "Jefferson / Arcade", terreno: "Área Populada" },
            "J11": { nome: "Statham / Bogart", terreno: "Estrada" },
            "K1": { nome: "Clayton / Mountain City / Tiger", terreno: "Montanha / Misto" },
            "K2": { nome: "Wiley / Lakemont / Lake Rabun", terreno: "Lago" },
            "K3": { nome: "Tallulah Falls / Turnerville", terreno: "Montanha / Misto" },
            "K7": { nome: "Homer", terreno: "Estrada" },
            "K9": { nome: "Commerce / Apple Valley", terreno: "Área Populada" },
            "K10": { nome: "Nicholson", terreno: "Estrada" },
            "K11": { nome: "Clarksboro / Attica", terreno: "Estrada" },
            "L4": { nome: "Toccoa / Toccoa Falls", terreno: "Área Populada" },
            "L11": { nome: "Hull", terreno: "Área Populada" },
            "L12": { nome: "Athens / Whitehall", terreno: "Área Populada" },
            "M5": { nome: "Eastanollee / Avalon / Martin", terreno: "Estrada" },
            "M7": { nome: "Carnesville / Ashland", terreno: "Estrada" },
            "M9": { nome: "Ila / Danielsville", terreno: "Estrada" },
            "N5": { nome: "Lake Hartwell (Divisa GA/SC)", terreno: "Lago" },
            "N6": { nome: "Lavonia / Gumlog", terreno: "Área Populada" },
            "N8": { nome: "Royston / Franklin Springs", terreno: "Área Populada" },
            "O3": { nome: "Walhalla / Avondale", terreno: "Área Populada" },
            "O4": { nome: "Westminster / Oakway", terreno: "Área Populada" },
            "O7": { nome: "Bowersville / Canon / Air Line", terreno: "Estrada" },
            "O9": { nome: "Bowman / Harper", terreno: "Estrada" },
            "P3": { nome: "Seneca / Lake Keowee / Richland", terreno: "Lago" },
            "P5": { nome: "Fair Play", terreno: "Lago" },
            "P7": { nome: "Hartwell", terreno: "Área Populada" },
            "P9": { nome: "Dewy Rose", terreno: "Estrada" }
        }
    }

};

/**
 * Calcula o centro exato (em % de 0 a 100 dentro da caixa da grade) de uma coordenada.
 */
window.TWDViagem.obterCentroSetor = function obterCentroSetor(mapaId, coordenada) {
    const mapa = window.TWDViagem.MAPAS[mapaId];
    if (!mapa || !coordenada) return null;

    const match = String(coordenada).toUpperCase().match(/^([A-P])(\d{1,2})$/);
    if (!match) return null;

    const colIdx = window.TWDViagem.COLUNAS.indexOf(match[1]);
    const rowIdx = parseInt(match[2], 10) - 1;
    if (colIdx < 0 || rowIdx < 0 || rowIdx >= window.TWDViagem.LINHAS.length) return null;

    const somaX = mapa.pesosColunas.reduce((a, b) => a + b, 0);
    const somaY = mapa.pesosLinhas.reduce((a, b) => a + b, 0);

    let acumX = 0;
    for (let i = 0; i < colIdx; i++) acumX += mapa.pesosColunas[i];
    const centroX = ((acumX + mapa.pesosColunas[colIdx] / 2) / somaX) * 100;

    let acumY = 0;
    for (let j = 0; j < rowIdx; j++) acumY += mapa.pesosLinhas[j];
    const centroY = ((acumY + mapa.pesosLinhas[rowIdx] / 2) / somaY) * 100;

    return { x: centroX, y: centroY };
};


/**
 * Calcula a distância aproximada em quilômetros entre duas coordenadas
 * utilizando a escala oficial do mapa (~10 km por setor interno).
 */
window.TWDViagem.calcularDistanciaKm = function calcularDistanciaKm(mapaId, coordA, coordB) {
    const mapa = window.TWDViagem.MAPAS[mapaId];
    if (!mapa || !coordA || !coordB) return null;
    if (String(coordA).toUpperCase() === String(coordB).toUpperCase()) return 0;

    const cA = window.TWDViagem.obterCentroSetor(mapaId, coordA);
    const cB = window.TWDViagem.obterCentroSetor(mapaId, coordB);
    if (!cA || !cB) return null;

    // Largura/altura útil da grade em número de setores internos (~14.95 cols × 11.75 rows em VA/GA)
    const somaX = mapa.pesosColunas.reduce((a, b) => a + b, 0);
    const somaY = mapa.pesosLinhas.reduce((a, b) => a + b, 0);
    const setorBaseX = mapa.pesosColunas[1]; // largura de 1 setor interno = 10 km
    const setorBaseY = mapa.pesosLinhas[1];  // altura de 1 setor interno = 10 km

    const dxSetores = ((cB.x - cA.x) / 100) * (somaX / setorBaseX);
    const dySetores = ((cB.y - cA.y) / 100) * (somaY / setorBaseY);

    return Math.round(Math.hypot(dxSetores, dySetores) * 10);
};
