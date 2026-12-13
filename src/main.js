import './style.css';
import { Game } from './game/Game.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);
game.start();

// Sinash uchun
window.__party = game;
