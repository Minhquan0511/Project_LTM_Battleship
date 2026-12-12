// Toàn bộ asset SVG được xuất trực tiếp từ Figma (không vẽ lại).
import anchor from './icons/anchor.svg';
import navHome from './icons/nav-home.svg';
import navHomeActive from './icons/nav-home-active.svg';
import navLobby from './icons/nav-lobby.svg';
import navLobbyActive from './icons/nav-lobby-active.svg';
import navRank from './icons/nav-rank.svg';
import navRankActive from './icons/nav-rank-active.svg';
import captain from './icons/captain.svg';
import chevronDown from './icons/chevron-down.svg';
import modeQuick from './icons/mode-quick.svg';
import modeFriends from './icons/mode-friends.svg';
import modeAi from './icons/mode-ai.svg';
import arrowRight from './icons/arrow-right.svg';
import eye from './icons/eye.svg';
import roomAnchor from './icons/room-anchor.svg';
import bolt from './icons/bolt.svg';
import target from './icons/target.svg';
import send from './icons/send.svg';
import trophyCup from './icons/trophy-cup.svg';
import trophy from './icons/trophy.svg';
import crown from './icons/crown.svg';
import crownSilver from './icons/crown-silver.svg';
import anchorV2 from './icons/anchor-v2.svg';
import bell from './icons/bell.svg';
import fleetCrown from './icons/fleet-crown.svg';
import fleetStar from './icons/fleet-star.svg';
import fleetAnchor from './icons/fleet-anchor.svg';

import heroAir from './hero/air.svg';
import heroWaves from './hero/waves.svg';
import heroHull from './hero/hull.svg';
import heroDeck from './hero/deck.svg';
import heroBridge from './hero/bridge.svg';
import heroSmoke from './hero/smoke.svg';
import radar from './icons/radar.svg';
import eloCompare from './icons/elo-compare.svg';
import robot from './icons/robot.svg';
import crownSilverLg from './icons/crown-silver-lg.svg';
import play from './icons/play.svg';
import lifebuoy from './icons/lifebuoy.svg';
import flag from './icons/flag.svg';
import rematch from './icons/rematch.svg';
import wifiOff from './icons/wifi-off.svg';
import pause from './icons/pause.svg';
import captain46 from './icons/captain-46.svg';
import captain53 from './icons/captain-53.svg';
import captain42 from './icons/captain-42.svg';
import captain37 from './icons/captain-37.svg';
import crownSilver50 from './icons/crown-silver-50.svg';
import trophy50 from './icons/trophy-50.svg';
import search from './icons/search.svg';
import crownSilver80 from './icons/crown-silver-80.svg';
import playhead from './icons/playhead.svg';
import miniAir from './hero-mini/air.svg';
import miniWaves from './hero-mini/waves.svg';
import miniHull from './hero-mini/hull.svg';
import miniDeck from './hero-mini/deck.svg';
import miniBridge from './hero-mini/bridge.svg';
import miniSmoke from './hero-mini/smoke.svg';
import roomAir from './hero-room/air.svg';
import roomWaves from './hero-room/waves.svg';
import roomHull from './hero-room/hull.svg';
import roomHullKraken from './hero-room/hull-kraken.svg';
import roomDeck from './hero-room/deck.svg';
import roomBridge from './hero-room/bridge.svg';
import roomSmoke from './hero-room/smoke.svg';
import registerAir from './hero-register/air.svg';
import registerWaves from './hero-register/waves.svg';
import registerHull from './hero-register/hull.svg';
import registerDeck from './hero-register/deck.svg';
import registerBridge from './hero-register/bridge.svg';
import foundAir from './hero-found/air.svg';
import foundWaves from './hero-found/waves.svg';
import foundHull from './hero-found/hull.svg';
import foundDeck from './hero-found/deck.svg';
import foundBridge from './hero-found/bridge.svg';
import foundSmoke from './hero-found/smoke.svg';
import loginAir from './hero-login/air.svg';
import loginWaves from './hero-login/waves.svg';
import loginHull from './hero-login/hull.svg';
import loginDeck from './hero-login/deck.svg';
import loginBridge from './hero-login/bridge.svg';
import loginSmoke from './hero-login/smoke.svg';

import placeCarrier from './ships/place-carrier.svg';
import placeBattleship from './ships/place-battleship.svg';
import placeCruiser from './ships/place-cruiser.svg';
import placeSubmarine from './ships/place-submarine.svg';
import placeDestroyer from './ships/place-destroyer.svg';
import listCarrier from './ships/list-carrier.svg';
import listBattleship from './ships/list-battleship.svg';
import listCruiser from './ships/list-cruiser.svg';
import listSubmarine from './ships/list-submarine.svg';
import listDestroyer from './ships/list-destroyer.svg';
import battleCarrier from './ships/battle-carrier.svg';
import battleBattleship from './ships/battle-battleship.svg';
import battleCruiser from './ships/battle-cruiser.svg';
import battleSubmarineSunk from './ships/battle-submarine-sunk.svg';
import battleDestroyer from './ships/battle-destroyer.svg';
import battleSubmarine from './ships/battle-submarine.svg';
import battleDestroyerSunk from './ships/battle-destroyer-sunk.svg';

import miss from './board/miss.svg';
import hitSmall from './board/hit-small.svg';
import hit from './board/hit.svg';
import legendHit from './board/legend-hit.svg';
import sunk from './board/sunk.svg';
import crosshair from './board/crosshair.svg';

export const icons = {
  anchor,
  navHome,
  navHomeActive,
  navLobby,
  navLobbyActive,
  navRank,
  navRankActive,
  captain,
  chevronDown,
  modeQuick,
  modeFriends,
  modeAi,
  arrowRight,
  eye,
  roomAnchor,
  bolt,
  target,
  send,
  trophyCup,
  trophy,
  crown,
  crownSilver,
  anchorV2,
  bell,
  fleetCrown,
  fleetStar,
  fleetAnchor,
  radar,
  eloCompare,
  robot,
  crownSilverLg,
  play,
  lifebuoy,
  flag,
  rematch,
  wifiOff,
  pause,
  captain46,
  captain53,
  captain42,
  captain37,
  crownSilver50,
  trophy50,
  search,
  crownSilver80,
  playhead,
};

export const heroArt = {
  home: { air: heroAir, waves: heroWaves, hull: heroHull, deck: heroDeck, bridge: heroBridge, smoke: heroSmoke },
  mini: { air: miniAir, waves: miniWaves, hull: miniHull, deck: miniDeck, bridge: miniBridge, smoke: miniSmoke },
  room: { air: roomAir, waves: roomWaves, hull: roomHull, deck: roomDeck, bridge: roomBridge, smoke: roomSmoke },
  roomKraken: { air: roomAir, waves: roomWaves, hull: roomHullKraken, deck: roomDeck, bridge: roomBridge, smoke: roomSmoke },
  register: { air: registerAir, waves: registerWaves, hull: registerHull, deck: registerDeck, bridge: registerBridge, smoke: loginSmoke },
  found: { air: foundAir, waves: foundWaves, hull: foundHull, deck: foundDeck, bridge: foundBridge, smoke: foundSmoke },
  login: { air: loginAir, waves: loginWaves, hull: loginHull, deck: loginDeck, bridge: loginBridge, smoke: loginSmoke },
};

export const shipArt = {
  place: {
    carrier: placeCarrier,
    battleship: placeBattleship,
    cruiser: placeCruiser,
    submarine: placeSubmarine,
    destroyer: placeDestroyer,
  },
  list: {
    carrier: listCarrier,
    battleship: listBattleship,
    cruiser: listCruiser,
    submarine: listSubmarine,
    destroyer: listDestroyer,
  },
  battle: {
    carrier: battleCarrier,
    battleship: battleBattleship,
    cruiser: battleCruiser,
    submarine: battleSubmarine,
    destroyer: battleDestroyer,
  },
};

/** Mô hình "Thân tàu hư hại" – chỉ Figma xuất cho tàu ngầm và tàu khu trục */
export const sunkShipArt: Partial<Record<keyof typeof shipArt.battle, string>> = {
  submarine: battleSubmarineSunk,
  destroyer: battleDestroyerSunk,
};

export const boardArt = { miss, hitSmall, hit, legendHit, sunk, crosshair };
