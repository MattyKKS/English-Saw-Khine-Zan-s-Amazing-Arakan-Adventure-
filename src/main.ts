import Phaser from 'phaser';
import { BootScene }     from './scenes/BootScene';
import { WorldMapScene } from './scenes/WorldMapScene';
import { GameScene }     from './scenes/GameScene';
import { QuizScene }     from './scenes/QuizScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  backgroundColor: '#0d0d2e',
  parent: 'game-container',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },
  scene: [BootScene, WorldMapScene, GameScene, QuizScene],
};

new Phaser.Game(config);
