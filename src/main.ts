import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from './engine/PhysicsWorld';
import { SceneManager } from './engine/SceneManager';
import { InputManager } from './engine/InputManager';
import { AudioManager } from './engine/AudioManager';
import { BallTrailManager } from './engine/AssetFactory';
import { TableBuilder } from './table/TableBuilder';
import { PLAYFIELD_CONFIG } from './table/PlayfieldConfig';
import { RulesEngine } from './game/RulesEngine';
import { SaveSystem } from './game/SaveSystem';
import { HoloDmd } from './ui/HoloDmd';
import { HudOverlay } from './ui/HudOverlay';
import { SettingsMenu } from './ui/SettingsMenu';

interface BallEntity {
  body: RAPIER.RigidBody;
  colliderHandle: number;
  mesh: THREE.Mesh;
  stuckTimer: number;
}

async function bootstrap(): Promise<void> {
  const container = document.getElementById('app');
  if (!container) throw new Error('Missing #app container');

  const physics = new PhysicsWorld();
  await physics.init();

  const sceneManager = new SceneManager(container);
  const input = new InputManager();
  const audio = new AudioManager();
  const ballTrails = new BallTrailManager(sceneManager.scene);
  const dmd = new HoloDmd(container);
  dmd.setHighScores(SaveSystem.loadHighScores());

  let settings = SaveSystem.loadSettings();
  audio.setMuted(settings.muted);
  audio.setVolume(settings.volume);
  sceneManager.setBloomEnabled(settings.bloomEnabled);

  const balls: BallEntity[] = [];
  const drainedHandles: number[] = [];

  const ballGeo = new THREE.SphereGeometry(PLAYFIELD_CONFIG.ballRadius, 32, 32);
  const ballMat = new THREE.MeshStandardMaterial({
    color: 0xeef7ff,
    metalness: 0.85,
    roughness: 0.14,
    emissive: 0x225577,
    emissiveIntensity: 0.45,
    envMapIntensity: 1.8,
  });

  const laneCenterX = PLAYFIELD_CONFIG.width / 2 - PLAYFIELD_CONFIG.plungerLaneWidth / 2;
  const ballSpawn = {
    x: laneCenterX,
    y: PLAYFIELD_CONFIG.ballRadius + 0.01,
    z: PLAYFIELD_CONFIG.plungerRestZ - 0.4,
  };

  const spawnBall = (x = ballSpawn.x, y = ballSpawn.y, z = ballSpawn.z, vx = 0, vz = 0): BallEntity => {
    const body = physics.createBall(x, y, z);
    if (vx !== 0 || vz !== 0) {
      body.setLinvel({ x: vx, y: 0, z: vz }, true);
    }
    const colliderHandle = body.collider(0).handle;
    const mesh = new THREE.Mesh(ballGeo, ballMat);
    mesh.castShadow = true;
    sceneManager.scene.add(mesh);
    const entity: BallEntity = { body, colliderHandle, mesh, stuckTimer: 0 };
    balls.push(entity);
    return entity;
  };

  const removeBall = (entity: BallEntity) => {
    sceneManager.scene.remove(entity.mesh);
    physics.world.removeRigidBody(entity.body);
    const idx = balls.indexOf(entity);
    if (idx !== -1) balls.splice(idx, 1);
  };

  const clearAllBalls = () => {
    while (balls.length > 0) {
      removeBall(balls[0]);
    }
  };

  let tiltMeter = 0;
  let isTilted = false;
  let pendingHighScoreBadge: string | undefined;
  let pendingHighScoreValue = 0;
  let pendingHighScorePlayer = 0;

  let tableRef!: ReturnType<TableBuilder['build']>;

  const rules = new RulesEngine({
    onCallout: (title, sub) => dmd.showCallout(title, sub ?? '', 2.6),
    onStartMultiball: () => {
      audio.playMultiball();
      const ufoPos = tableRef.ufo.getPosition();
      while (balls.length < 3) {
        const angle = (balls.length - 1) * 0.6;
        spawnBall(ufoPos.x + Math.sin(angle) * 0.3, 0.35, ufoPos.z + 0.35, Math.sin(angle) * 6, 10);
      }
    },
    onBallSaveTrigger: () => {
      const b = spawnBall();
      b.body.setLinvel({ x: 0, y: 0, z: -20 }, true);
      audio.playPlunger();
    },
    onHighScoreQualified: (playerIdx, score, badge) => {
      if (SaveSystem.qualifiesForHighScore(score)) {
        pendingHighScorePlayer = playerIdx;
        pendingHighScoreValue = score;
        pendingHighScoreBadge = badge;
        rules.phase = 'highScoreEntry';
        dmd.startHighScoreEntry(playerIdx, score);
        audio.playHighScoreFanfare();
      } else {
        dmd.showCallout('GAME OVER', `FINAL SCORE: ${score.toLocaleString()}`, 4.0);
      }
    },
    onGameOver: () => {
      tableRef.ufo.setLockedBallsVisual(0);
    },
  });

  const table = new TableBuilder(sceneManager.scene, physics);
  tableRef = table.build(
    (handle) => balls.find((b) => b.colliderHandle === handle)?.body,
    (handle) => drainedHandles.push(handle),
    {
      onBumperHit: () => {
        rules.onBumperHit();
        audio.playBumper();
      },
      onSlingshotHit: () => {
        rules.onSlingshotHit();
        audio.playSlingshot();
      },
      onSpinnerTick: (_id, totalTicks) => {
        rules.onSpinnerTick();
        audio.playSpinnerTick(totalTicks % 16);
      },
      onMultiplierChange: (mult) => {
        rules.onMultiplierChanged(mult);
        audio.playUfoHit();
      },
      onKickbackFire: () => {
        rules.onKickbackSave();
        audio.playPlunger();
      },
      onRampEnter: () => {
        rules.onRampShot();
        audio.playRamp();
      },
      onUfoHit: () => {
        rules.onUfoHit();
        audio.playUfoHit();
        if (rules.activePlayer) {
          tableRef.ufo.setLockedBallsVisual(rules.activePlayer.ufoLocks);
        }
      },
    }
  );

  tableRef.setGlassEnabled(settings.glassEnabled);

  const startGame = (playerCount: number) => {
    clearAllBalls();
    tiltMeter = 0;
    isTilted = false;
    tableRef.channels.resetMultiplier();
    tableRef.channels.armKickback();
    tableRef.ufo.setLockedBallsVisual(0);
    rules.startNewGame(playerCount);
    spawnBall();
    audio.startMusic();
    audio.setMultiballMusic(false);
    audio.playPlunger();
  };

  const settingsMenu = new SettingsMenu(container, settings, {
    onChange: (next) => {
      settings = next;
      SaveSystem.saveSettings(next);
      audio.setMuted(next.muted);
      audio.setVolume(next.volume);
      tableRef.setGlassEnabled(next.glassEnabled);
      sceneManager.setBloomEnabled(next.bloomEnabled);
    },
    onResetHighScores: () => {
      const defaults = SaveSystem.resetHighScores();
      dmd.setHighScores(defaults);
      dmd.showCallout('HIGH SCORES RESET', 'DEFAULTS RESTORED');
    },
    onCycleCamera: () => {
      sceneManager.toggleCameraMode();
    },
  });

  const hud = new HudOverlay(container, startGame, () => settingsMenu.toggle());

  // Spawn an initial ball in the plunger lane so it's immediately visible in Attract Mode
  spawnBall();

  let lastTime = performance.now();
  let fpsTimer = 0;
  let frameCount = 0;
  let currentFps = 60;

  const applyNudge = (ix: number, iz: number) => {
    if (isTilted || (rules.phase !== 'playing' && rules.phase !== 'multiball')) return;
    tiltMeter += 1.0;
    sceneManager.addShake(ix * 0.035, iz * 0.035);
    for (const b of balls) {
      const pos = b.body.translation();
      const inLane = Math.abs(pos.x - laneCenterX) < 0.3 && pos.z > -3.5;
      if (!inLane) {
        b.body.applyImpulse({ x: ix, y: 0, z: iz }, true);
      }
    }
    if (tiltMeter >= 3.0) {
      isTilted = true;
      audio.playTilt();
      dmd.showCallout('TILT!', 'FLIPPERS LOCKED', 3.0);
    }
  };

  const tick = (now: number) => {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    input.pollGamepad();

    if (input.justPressed('Escape')) settingsMenu.toggle();
    if (input.justPressed('KeyM')) {
      settings.muted = !settings.muted;
      audio.setMuted(settings.muted);
      SaveSystem.saveSettings(settings);
    }
    if (input.justPressed('KeyC')) sceneManager.toggleCameraMode();
    if (input.justPressed('KeyD')) tableRef.ramps.toggleDiverter();
    if (input.justPressed('KeyG')) {
      settings.glassEnabled = tableRef.toggleGlass();
      SaveSystem.saveSettings(settings);
    }

    if (rules.phase === 'attract' || rules.phase === 'gameOver') {
      tableRef.flippers.setInputs(false, false);
      tableRef.flippers.stepPhysics(Math.min(dt, 0.05));
      if (input.justPressed('Enter') || input.justPressed('Digit1')) startGame(1);
      else if (input.justPressed('Digit2')) startGame(2);
      else if (input.justPressed('Digit3')) startGame(3);
      else if (input.justPressed('Digit4')) startGame(4);
    } else if (rules.phase === 'highScoreEntry') {
      tableRef.flippers.setInputs(false, false);
      tableRef.flippers.stepPhysics(Math.min(dt, 0.05));
      if (input.justPressed('KeyZ') || input.justPressed('ShiftLeft') || input.justPressed('ArrowLeft')) {
        dmd.cycleInitialChar(-1);
        audio.playFlipper();
      }
      if (input.justPressed('Slash') || input.justPressed('ShiftRight') || input.justPressed('ArrowRight')) {
        dmd.cycleInitialChar(1);
        audio.playFlipper();
      }
      if (input.justPressed('Space') || input.justPressed('Enter')) {
        const completed = dmd.confirmInitialChar();
        audio.playUfoHit();
        if (completed) {
          const updated = SaveSystem.submitHighScore(completed, pendingHighScoreValue, pendingHighScoreBadge);
          dmd.setHighScores(updated);
          rules.phase = 'attract';
          dmd.showCallout(`SAVED: ${completed}`, `${pendingHighScoreValue.toLocaleString()} PTS`, 3.5);
          void pendingHighScorePlayer;
        }
      }
    } else if (settingsMenu.isOpen()) {
      tableRef.flippers.setInputs(false, false);
      tableRef.flippers.stepPhysics(Math.min(dt, 0.05));
    } else {
      if (input.justPressed('KeyQ')) applyNudge(-2.8, -1.2);
      if (input.justPressed('KeyE')) applyNudge(2.8, -1.2);
      if (input.justPressed('KeyW') || input.justPressed('ArrowUp')) applyNudge(0, -3.2);

      tiltMeter = Math.max(0, tiltMeter - dt * 0.65);

      const leftJust =
        input.justPressed('KeyZ') ||
        input.justPressed('ShiftLeft') ||
        input.justPressed('ArrowLeft') ||
        input.justPressed('TouchLeft') ||
        input.justPressed('GpLeft');
      const rightJust =
        input.justPressed('Slash') ||
        input.justPressed('ShiftRight') ||
        input.justPressed('ArrowRight') ||
        input.justPressed('TouchRight') ||
        input.justPressed('GpRight');

      const leftFlip =
        input.isHeld('KeyZ') ||
        input.isHeld('ShiftLeft') ||
        input.isHeld('ArrowLeft') ||
        input.isHeld('TouchLeft') ||
        input.isHeld('GpLeft');
      const rightFlip =
        input.isHeld('Slash') ||
        input.isHeld('ShiftRight') ||
        input.isHeld('ArrowRight') ||
        input.isHeld('TouchRight') ||
        input.isHeld('GpRight');

      if (!isTilted && leftJust) {
        tableRef.channels.cycleRollovers('left');
        audio.playFlipper();
      }
      if (!isTilted && rightJust) {
        tableRef.channels.cycleRollovers('right');
        audio.playFlipper();
      }

      tableRef.flippers.setInputs(leftFlip, rightFlip);
      tableRef.flippers.setTilted(isTilted);

      if (balls.length > 0) {
        const primaryBall = balls[0].body;
        if (input.justReleased('Space')) {
          const p = primaryBall.translation();
          if (Math.abs(p.x - laneCenterX) < 0.3 && p.z > PLAYFIELD_CONFIG.plungerRestZ - 0.8) {
            audio.playPlunger();
          }
        }
        tableRef.plunger.update(dt, input.isHeld('Space'), input.justReleased('Space'), primaryBall);
      }

      // Detect when ball leaves plunger lane & run Ball-Search anti-stuck watchdog
      for (const b of balls) {
        const p = b.body.translation();
        const inPlungerLane = Math.abs(p.x - laneCenterX) < 0.3 && p.z > -3.5;
        if (!inPlungerLane) {
          rules.onBallLaunched();
          const vel = b.body.linvel();
          const speed = Math.hypot(vel.x, vel.y, vel.z);
          if (speed < 0.25) {
            b.stuckTimer += dt;
            if (b.stuckTimer > 5.0) {
              b.stuckTimer = 0;
              b.body.applyImpulse({ x: (Math.random() - 0.5) * 4.0, y: 1.5, z: 3.5 }, true);
              dmd.showCallout('BALL SEARCH', 'SOLENOID PULSE', 1.6);
            }
          } else {
            b.stuckTimer = 0;
          }
        }
      }

      physics.step(dt, (subDt) => {
        tableRef.flippers.stepPhysics(subDt);
      });

      // Clamp maximum ball speed for readable, controllable arcade physics
      for (const b of balls) {
        physics.clampBallSpeed(b.body);
      }

      // Handle drained or out-of-bounds balls
      for (const b of [...balls]) {
        const p = b.body.translation();
        if (p.y < -2.0 || p.z > PLAYFIELD_CONFIG.length / 2 + 1.0) {
          drainedHandles.push(b.colliderHandle);
        }
      }

      while (drainedHandles.length > 0) {
        const h = drainedHandles.shift()!;
        const entity = balls.find((b) => b.colliderHandle === h);
        if (!entity) continue;
        removeBall(entity);

        const outcome = rules.onBallDrained(balls.length, isTilted);
        if (outcome === 'nextBall' || outcome === 'gameOver') {
          audio.playDrain();
        }
        if (outcome === 'nextBall') {
          tiltMeter = 0;
          isTilted = false;
          tableRef.channels.resetMultiplier();
          tableRef.channels.armKickback();
          if (rules.activePlayer) {
            tableRef.ufo.setLockedBallsVisual(rules.activePlayer.ufoLocks);
          }
          spawnBall();
        }
      }

      audio.setMultiballMusic(rules.phase === 'multiball');
      rules.update(dt);
    }

    // Sync ball visuals & energy trails
    const trailPositions: THREE.Vector3[] = [];
    for (const b of balls) {
      const pos = b.body.translation();
      const rot = b.body.rotation();
      b.mesh.position.set(pos.x, pos.y, pos.z);
      b.mesh.quaternion.set(rot.x, rot.y, rot.z, rot.w);
      trailPositions.push(b.mesh.position);
    }
    ballTrails.update(trailPositions, rules.phase === 'multiball');

    tableRef.inserts.update(dt, {
      isAttract: rules.phase === 'attract' || rules.phase === 'gameOver',
      ballSaveActive: rules.isBallSaveActive(),
      ufoLocks: rules.activePlayer?.ufoLocks ?? 0,
      isMultiball: rules.phase === 'multiball',
    });
    tableRef.updateVisuals(dt);
    const followTarget = balls[0]?.body.translation();
    sceneManager.update(dt, followTarget);
    sceneManager.render();

    frameCount++;
    fpsTimer += dt;
    if (fpsTimer >= 0.25) {
      currentFps = Math.round(frameCount / fpsTimer);
      frameCount = 0;
      fpsTimer = 0;
    }

    dmd.update(dt, rules.phase === 'attract' || rules.phase === 'gameOver');
    hud.update(
      rules.phase,
      rules.activePlayer,
      rules.players,
      rules.isBallSaveActive(),
      currentFps,
      sceneManager.getCameraMode().toUpperCase(),
      tableRef.plunger.getChargeRatio()
    );

    input.endFrame();
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);
}

bootstrap().catch((err) => {
  console.error('Failed to boot Pinball Phase 6:', err);
});
