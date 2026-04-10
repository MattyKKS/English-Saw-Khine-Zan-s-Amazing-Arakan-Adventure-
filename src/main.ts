import Phaser from 'phaser';
import { BootScene }     from './scenes/BootScene';
import { WorldMapScene } from './scenes/WorldMapScene';
import { GameScene }     from './scenes/GameScene';
import { QuizScene }     from './scenes/QuizScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width:  1280,
  height: 720,
  backgroundColor: '#0d0d2e',
  parent: 'game-container',
  scale: {
    mode:       Phaser.Scale.EXPAND,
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

function startGame() {
  new Phaser.Game(config);
}

// Facebook Instant Games: wait for SDK init before launching
if (typeof FBInstant !== 'undefined') {
  FBInstant.initializeAsync()
    .then(() => {
      FBInstant.setLoadingProgress(100);
      return FBInstant.startGameAsync();
    })
    .then(startGame)
    .catch(startGame);   // if FB init fails, still launch the game
} else {
  startGame();
}
