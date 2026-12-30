import { keyName } from '../input/keybinds';
/** Coins and prices. Pure data and maths, no game state. */
export const COIN_VALUE: Record<string, number> = {
  walker: 5, runner: 7, spitter: 15, exploder: 12, leaper: 15, screamer: 25, stalker: 20, armored: 35, brute: 40,
};
export const BOSS_COINS = 200;
export const coinValue = (type: string, boss = false): number => (boss ? BOSS_COINS : (COIN_VALUE[type] ?? 5));
export const waveBonus = (wave: number): number => 30 + wave * 10;

export const GUN_MAX_LEVEL = 3;
const GUN_UPGRADE_PRICE = [200, 350, 550];
export const gunUpgradePrice = (level: number): number => GUN_UPGRADE_PRICE[level] ?? 0;
export const gunDamageMul = (level = 0): number => 1 + 0.25 * level;
export const gunMagMul = (level = 0): number => 1 + 0.2 * level;
export const gunReloadMul = (level = 0): number => 1 - 0.1 * level;

/** Repeat purchases of the same item get more expensive. */
export const priceOf = (base: number, growth: number, bought: number): number =>
  Math.round((base * Math.pow(growth, bought)) / 5) * 5;

export const GUN_PRICES: Record<string, number> = {
  shotgun: 150, smg: 300, rifle: 500, sniper: 900, lmg: 800, launcher: 1000, katana: 500,
  pistol: 40, p250: 60, dualies: 90, fiveseven: 90, cz75: 110, r8: 160, deagle: 180, zeus: 120,
  ump45: 250, mp9: 260, bizon: 320, mp7: 320, p90: 420, mag7: 200, xm1014: 350, ssg08: 350, negev: 750,
  famas: 380, m4a1s: 520, m4a4: 550, aug: 600, scar20: 1000,
};

export const NADE_PRICES: Record<string, number> = { he: 60, flash: 40, smoke: 60, molotov: 80, decoy: 10 };
export const NADE_DESC: Record<string, string> = {
  he: 'Explodes after 1.6 s. Hurts you too.',
  flash: 'Stuns zombies. Look away.',
  smoke: '18 s of cover. Slows zombies inside and puts out fire.',
  molotov: 'Sets the ground alight for 7 s.',
  decoy: 'Fake gunfire that draws zombies to it.',
};

export const SCOPE_PRICE = 120;
export const RED_DOT_COINS = 150;

export interface ShopItem {
  id: string;
  cat: 'Barricades' | 'Turrets' | 'Health' | 'Buffs';
  name: string;
  desc: string;
  price: number;
  growth: number;
  /** Level-up upgrade this item grants, if it is one. */
  upgrade?: string;
}

export const SHOP_ITEMS: ShopItem[] = [
  { id: 'barricade', cat: 'Barricades', name: 'Barricade', get desc() { return `Sandbags and planks. Press ${keyName('v')} to build it in front of you. Zombies must break it; you can shoot and jump over it.`; }, price: 80, growth: 1 },
  { id: 'turret', cat: 'Turrets', name: 'Sentry turret', get desc() { return `Auto-turret. Press ${keyName('t')} to move your turrets to you.`; }, price: 500, growth: 1.6, upgrade: 'turret' },
  { id: 'turretdmg', cat: 'Turrets', name: 'Turret caliber', desc: 'Turrets deal +50% damage.', price: 300, growth: 1.5, upgrade: 'turretdmg' },
  { id: 'turretrate', cat: 'Turrets', name: 'Turret servos', desc: 'Turrets fire 35% faster and see farther.', price: 300, growth: 1.5, upgrade: 'turretrate' },
  { id: 'drone', cat: 'Turrets', name: 'Combat drone', desc: 'A drone that follows you and shoots.', price: 600, growth: 1.7, upgrade: 'drone' },
  { id: 'medkit', cat: 'Health', name: 'Medkit', desc: 'Restore 60 health now.', price: 60, growth: 1 },
  { id: 'armor', cat: 'Health', name: 'Kevlar vest', desc: '+35 armor.', price: 120, growth: 1.2, upgrade: 'armor' },
  { id: 'maxhp', cat: 'Health', name: 'Max health', desc: '+30 max health and heal 50.', price: 250, growth: 1.4, upgrade: 'hp' },
  { id: 'regen', cat: 'Health', name: 'Field medic', desc: 'Regenerate health over time.', price: 300, growth: 1.4, upgrade: 'regen' },
  { id: 'ammo', cat: 'Health', name: 'Ammo crate', desc: 'Full reserves for every gun you own.', price: 100, growth: 1 },
  { id: 'stim', cat: 'Buffs', name: 'Adrenaline shot', desc: '30 seconds of faster movement and fire rate.', price: 120, growth: 1 },
  { id: 'dmg', cat: 'Buffs', name: 'Heavy rounds', desc: '+22% bullet damage for the run.', price: 350, growth: 1.5, upgrade: 'dmg' },
  { id: 'rate', cat: 'Buffs', name: 'Hair trigger', desc: '+14% fire rate for the run.', price: 300, growth: 1.5, upgrade: 'rate' },
  { id: 'reload', cat: 'Buffs', name: 'Fast hands', desc: 'Reload 25% faster.', price: 200, growth: 1.5, upgrade: 'reload' },
  { id: 'speed', cat: 'Buffs', name: 'Light boots', desc: '+10% move speed.', price: 250, growth: 1.5, upgrade: 'speed' },
];
