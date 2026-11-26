// BALLZ – Ball-Definitionen (vom Server und vom Browser genutzt)
(function (root) {
  const RARITY = {
    rare: { name: 'Selten', color: '#4aa8ff', weight: 62 },
    epic: { name: 'Episch', color: '#b35cff', weight: 29 },
    legendary: { name: 'Legendär', color: '#ffb52e', weight: 9 },
  };

  // hp: Lebenspunkte, r: Radius, mass: Masse, speed: Reisegeschwindigkeit, dmg: Kontaktschaden
  const BALLS = {
    ember: {
      name: 'Glutball', rarity: 'rare', color: '#ff6a1f', color2: '#ffd23f',
      desc: 'Zieht eine brennende Feuerspur hinter sich her.',
      hp: 120, r: 30, mass: 1, speed: 280, dmg: 9,
    },
    frost: {
      name: 'Frostball', rarity: 'rare', color: '#7fe3ff', color2: '#e8fbff',
      desc: 'Treffer frieren Gegner ein und machen sie langsam.',
      hp: 130, r: 31, mass: 1.05, speed: 255, dmg: 10,
    },
    spike: {
      name: 'Stachelball', rarity: 'rare', color: '#9aa4b5', color2: '#e6ecf5',
      desc: 'Wirft 45% des Kontaktschadens auf den Angreifer zurück.',
      hp: 145, r: 31, mass: 1.15, speed: 235, dmg: 11,
    },
    bouncer: {
      name: 'Flummi', rarity: 'rare', color: '#ff4fa3', color2: '#ffe14f',
      desc: 'Wird bei jedem Wandabprall schneller und härter.',
      hp: 105, r: 27, mass: 0.85, speed: 320, dmg: 8,
    },
    toxic: {
      name: 'Giftball', rarity: 'rare', color: '#5cff4a', color2: '#d4ff9e',
      desc: 'Vergiftet Gegner bei Kontakt (stapelt bis zu 3x).',
      hp: 120, r: 30, mass: 1, speed: 265, dmg: 7,
    },
    titan: {
      name: 'Koloss', rarity: 'rare', color: '#6f7c91', color2: '#c9d3e3',
      desc: 'Riesig, schwer und kaum aufzuhalten.',
      hp: 230, r: 44, mass: 2.4, speed: 200, dmg: 14,
    },
    volt: {
      name: 'Blitzball', rarity: 'epic', color: '#2f8cff', color2: '#bfe6ff',
      desc: 'Treffer springen als Kettenblitz auf nahe Gegner über.',
      hp: 120, r: 30, mass: 1, speed: 290, dmg: 9,
    },
    saw: {
      name: 'Kreissäge', rarity: 'epic', color: '#d8dde6', color2: '#ff3b3b',
      desc: 'Drei rotierende Klingen zerschneiden alles in der Nähe.',
      hp: 125, r: 29, mass: 1, speed: 255, dmg: 7,
    },
    magnet: {
      name: 'Magnetball', rarity: 'epic', color: '#ff3355', color2: '#3d7bff',
      desc: 'Zieht Gegner in seiner Nähe unaufhaltsam an.',
      hp: 150, r: 32, mass: 1.3, speed: 240, dmg: 12,
    },
    mine: {
      name: 'Minenleger', rarity: 'epic', color: '#3b3f4a', color2: '#ff2e2e',
      desc: 'Verteilt explosive Minen in der Arena.',
      hp: 120, r: 30, mass: 1, speed: 275, dmg: 8,
    },
    vampire: {
      name: 'Vampirball', rarity: 'epic', color: '#8b0f2e', color2: '#ff5277',
      desc: 'Heilt sich um 60% des verursachten Schadens.',
      hp: 115, r: 29, mass: 0.95, speed: 285, dmg: 11,
    },
    blink: {
      name: 'Phasenball', rarity: 'epic', color: '#9d4dff', color2: '#e3c8ff',
      desc: 'Teleportiert sich hinter Gegner und rammt sie.',
      hp: 110, r: 28, mass: 0.95, speed: 270, dmg: 11,
    },
    rocket: {
      name: 'Raketenball', rarity: 'epic', color: '#ff8c1a', color2: '#f2f2f2',
      desc: 'Feuert zielsuchende Raketen auf Gegner ab.',
      hp: 115, r: 29, mass: 1, speed: 260, dmg: 8,
    },
    aegis: {
      name: 'Ägis', rarity: 'epic', color: '#ffcf3f', color2: '#fff6cf',
      desc: 'Ein Energieschild blockt Treffer und schleudert Gegner weg.',
      hp: 135, r: 31, mass: 1.1, speed: 250, dmg: 10,
    },
    nova: {
      name: 'Supernova', rarity: 'legendary', color: '#fff04a', color2: '#ff3df2',
      desc: 'Lädt sich auf und explodiert in einer gewaltigen Schockwelle.',
      hp: 140, r: 32, mass: 1.1, speed: 265, dmg: 10,
    },
    void: {
      name: 'Schwarzes Loch', rarity: 'legendary', color: '#1a0638', color2: '#b26bff',
      desc: 'Erzeugt Gravitationsfelder, die Gegner einsaugen und zermahlen.',
      hp: 145, r: 32, mass: 1.4, speed: 245, dmg: 10,
    },
    prism: {
      name: 'Prismaball', rarity: 'legendary', color: '#7dfff0', color2: '#ff7de9',
      desc: 'Feuert regelmäßig einen Fächer aus drei Laserstrahlen.',
      hp: 125, r: 30, mass: 1, speed: 270, dmg: 9,
    },
    hydra: {
      name: 'Hydra', rarity: 'legendary', color: '#17c99a', color2: '#c6ffe9',
      desc: 'Teilt sich beim Tod in zwei kleine Hydras auf.',
      hp: 135, r: 33, mass: 1.15, speed: 260, dmg: 11,
    },
  };

  const BALL_IDS = Object.keys(BALLS);
  const STARTER_BALLS = ['ember', 'frost', 'spike', 'toxic'];

  function rollRarity(rng, odds) {
    const r = rng() * 100;
    if (r < odds.legendary) return 'legendary';
    if (r < odds.legendary + odds.epic) return 'epic';
    return 'rare';
  }

  function randomBallOfRarity(rng, rarity) {
    const list = BALL_IDS.filter((id) => BALLS[id].rarity === rarity);
    return list[Math.floor(rng() * list.length)];
  }

  // Zieht n verschiedene Bälle, gewichtet nach Seltenheit
  function rollOptions(rng, n, exclude) {
    const out = [];
    let guard = 0;
    while (out.length < n && guard++ < 200) {
      const total = RARITY.rare.weight + RARITY.epic.weight + RARITY.legendary.weight;
      const odds = {
        legendary: (RARITY.legendary.weight / total) * 100,
        epic: (RARITY.epic.weight / total) * 100,
      };
      const id = randomBallOfRarity(rng, rollRarity(rng, odds));
      if (!out.includes(id) && !(exclude && exclude.includes(id))) out.push(id);
    }
    return out;
  }

  const api = { RARITY, BALLS, BALL_IDS, STARTER_BALLS, rollRarity, randomBallOfRarity, rollOptions };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BallData = api;
})(typeof self !== 'undefined' ? self : this);
