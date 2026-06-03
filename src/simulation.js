import * as THREE from 'three';
import { TrafficLight, Car, Student, ConfettiSystem } from './entities.js';

export class Simulation {
    constructor(scene, camera, uiHandler, controls, onEvent) {
        this.scene = scene;
        this.camera = camera;
        this.uiHandler = uiHandler;
        this.controls = controls;
        this.onEvent = onEvent || (() => { }); // Callback for AI events

        this.cars = [];
        this.trafficLights = [];
        this.student = null;
        this.confetti = new ConfettiSystem(scene);

        this.state = 'IDLE';
        this.timer = 0;
        this.timeLeft = 0;
        this.crossingStartTime = 0;
        this.forceFail = false;
        this.crossedOnRed = false;
        this.mistakeNotified = false;

        this.keys = {
            up: false,
            down: false
        };

        // Cinematic Vars
        this.failAnimTime = 0;
        this.camStartPos = new THREE.Vector3();
        this.camStartQuat = new THREE.Quaternion();
        this.targetCar = null;

        this.initEnvironment();
        this.setupInputs();
    }

    setupInputs() {
        window.addEventListener('keydown', (e) => {
            if (this.state === 'FAILED' || this.state === 'FAIL_SEQUENCE') return;
            if (e.code === 'ArrowUp') {
                this.keys.up = true;
            }
            if (e.code === 'ArrowDown') {
                this.keys.down = true;
            }
        });
        window.addEventListener('keyup', (e) => {
            if (e.code === 'ArrowUp') {
                this.keys.up = false;
            }

            if (e.code === 'ArrowDown') {
                this.keys.down = false;
            }
        });
    }

    initEnvironment() {
        // --- IMPROVED ENVIRONMENT ---

        // 1. Sky (Realistic gradient)
        this.scene.background = new THREE.Color(0x87CEEB);
        this.scene.fog = new THREE.Fog(0x87CEEB, 50, 200);

        // 2. Enhanced Lighting for PBR Materials
        // Ambient light for overall scene brightness
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambientLight);

        // Hemisphere light for sky/ground color variation
        this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5);
        this.scene.add(this.hemiLight);

        // Main directional light (sun)
        this.dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
        this.dirLight.position.set(30, 50, 30);
        this.dirLight.castShadow = true;
        this.dirLight.shadow.mapSize.width = 2048;
        this.dirLight.shadow.mapSize.height = 2048;
        this.dirLight.shadow.camera.left = -50;
        this.dirLight.shadow.camera.right = 50;
        this.dirLight.shadow.camera.top = 50;
        this.dirLight.shadow.camera.bottom = -50;
        this.scene.add(this.dirLight);

        // 3. Ground (Grass) with better material
        const groundGeo = new THREE.PlaneGeometry(500, 500);
        const groundMat = new THREE.MeshStandardMaterial({
            color: 0x55aa55,
            roughness: 0.9,
            metalness: 0.0
        });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.1;
        ground.receiveShadow = true;
        this.scene.add(ground);

        // 4. Road (Asphalt with grain)
        const roadGeo = new THREE.PlaneGeometry(24, 300);
        const roadMat = new THREE.MeshPhongMaterial({ color: 0x333333, shininess: 5 });
        const road = new THREE.Mesh(roadGeo, roadMat);
        road.rotation.x = -Math.PI / 2;
        road.receiveShadow = true;
        this.scene.add(road);

        // 5. Sidewalks
        const swGeo = new THREE.BoxGeometry(10, 0.4, 300);
        const swMat = new THREE.MeshLambertMaterial({ color: 0x999999 });
        const swL = new THREE.Mesh(swGeo, swMat); swL.position.set(-17, -0.2, 0); swL.receiveShadow = true; this.scene.add(swL);
        const swR = new THREE.Mesh(swGeo, swMat); swR.position.set(17, -0.2, 0); swR.receiveShadow = true; this.scene.add(swR);

        this.createZebraCrossing();
        this.createLaneMarkings();

        // 6. Simple Trees (Procedural)
        const treeGeo = new THREE.CylinderGeometry(0.5, 0.8, 2, 8);
        const treeMat = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
        const leavesGeo = new THREE.ConeGeometry(3, 6, 8);
        const leavesMat = new THREE.MeshLambertMaterial({ color: 0x228B22 });

        for (let i = 0; i < 40; i++) {
            const tree = new THREE.Group();
            const trunk = new THREE.Mesh(treeGeo, treeMat);
            trunk.position.y = 1;
            tree.add(trunk);
            const leaves = new THREE.Mesh(leavesGeo, leavesMat);
            leaves.position.y = 4;
            tree.add(leaves);

            const x = (Math.random() > 0.5 ? 1 : -1) * (25 + Math.random() * 20);
            const z = (Math.random() - 0.5) * 200;
            tree.position.set(x, 0, z);
            tree.scale.setScalar(0.8 + Math.random() * 0.4);
            tree.castShadow = true; // Group doesn't cast, meshes do
            trunk.castShadow = true;
            leaves.castShadow = true;
            this.scene.add(tree);
        }

        this.mainLight = new TrafficLight(-12.5, 5, Math.PI);
        this.scene.add(this.mainLight.group);
        this.trafficLights.push(this.mainLight);

        this.secLight = new TrafficLight(12.5, 5, 0);
        this.scene.add(this.secLight.group);
        this.trafficLights.push(this.secLight);

        this.pressToCrossLabel = this.createLabel(this.mainLight.group.position.clone().add(new THREE.Vector3(0, 2.5, 0)), "Click to Cross");

        this.createUrbanEnvironment();
        this.createStreetProps();
        this.createStopLines();

        // Initial setup
        this.cars = [];
        this.spawnInitialTraffic();

        this.student = new Student(-13, 4);
        this.scene.add(this.student.group);
        this.student.endPos = new THREE.Vector3(13, 0, 4);

        this.clickableObjects = [this.mainLight.buttonMesh];

        // Environment Props
        this.particleSystem = null;
        this.weatherType = 'Sunny';
        this.trafficDensity = 'Normal';
        this.spawnTimer = 0;
    }

    spawnInitialTraffic() {
        let countPerLane = 6;
        if (this.trafficDensity === 'Low') countPerLane = 3;
        if (this.trafficDensity === 'High') countPerLane = 10;

        // Realistic car color palette (12 colors)
        const carColors = [
            0x000000, // Black
            0xFFFFFF, // White
            0xC0C0C0, // Silver
            0x808080, // Gray
            0xFF0000, // Red
            0x0000FF, // Blue
            0x00FF00, // Green
            0xFFFF00, // Yellow
            0x8B4513, // Brown
            0x4B0082, // Indigo
            0xFF6347, // Tomato Red
            0x1E90FF  // Dodger Blue
        ];

        const getRandomColor = () => carColors[Math.floor(Math.random() * carColors.length)];

        // Lane 1: -X (Outer) -> Moves -Z (LHT: Coming from Right)
        for (let i = 0; i < countPerLane; i++) {
            const zPos = 40 + (i * (20 + Math.random() * 10));
            const car = new Car(getRandomColor(), zPos, 20 + (Math.random() * 4), -9.5, -1);
            this.scene.add(car.group);
            this.cars.push(car);
        }
        // Lane 2: -X (Inner) -> Moves -Z
        for (let i = 0; i < countPerLane; i++) {
            const zPos = 40 + (i * (20 + Math.random() * 10));
            const car = new Car(getRandomColor(), zPos, 14 + (Math.random() * 3), -3.5, -1);
            this.scene.add(car.group);
            this.cars.push(car);
        }

        // Lane 3: +X (Inner) -> Moves +Z (LHT: Going Away/Coming from behind if on left)
        for (let i = 0; i < countPerLane; i++) {
            const zPos = -40 - (i * (20 + Math.random() * 10));
            const car = new Car(getRandomColor(), zPos, 14 + (Math.random() * 3), 3.5, 1);
            this.scene.add(car.group);
            this.cars.push(car);
        }
        // Lane 4: +X (Outer) -> Moves +Z
        for (let i = 0; i < countPerLane; i++) {
            const zPos = -40 - (i * (20 + Math.random() * 10));
            const car = new Car(getRandomColor(), zPos, 20 + (Math.random() * 4), 9.5, 1);
            this.scene.add(car.group);
            this.cars.push(car);
        }
    }

    respawnTraffic() {
        // Clear existing
        this.cars.forEach(c => this.scene.remove(c.group));
        this.cars = [];
        this.spawnInitialTraffic();
    }

    setWeather(type) {
        this.weatherType = type;

        // Clear old particles
        if (this.particleSystem) {
            this.scene.remove(this.particleSystem);
            this.particleSystem = null;
        }

        let skyColor, fogColor, fogNear, fogFar, lightInt;

        switch (type) {
            case 'Sunny':
                skyColor = 0x87CEEB; fogColor = 0x87CEEB; fogNear = 20; fogFar = 100; lightInt = 1.0;
                break;
            case 'Rain':
                skyColor = 0x333333; fogColor = 0x333333; fogNear = 10; fogFar = 60; lightInt = 0.6;
                this.createParticles('rain');
                break;
            case 'Snow':
                skyColor = 0xCCCCCC; fogColor = 0xEEEEEE; fogNear = 5; fogFar = 50; lightInt = 0.8;
                this.createParticles('snow');
                break;
            case 'Foggy':
                skyColor = 0x777777; fogColor = 0x777777; fogNear = 2; fogFar = 30; lightInt = 0.5;
                break;
        }

        this.scene.background.setHex(skyColor);
        if (this.scene.fog) {
            this.scene.fog.color.setHex(fogColor);
            this.scene.fog.near = fogNear;
            this.scene.fog.far = fogFar;
        }
        this.dirLight.intensity = lightInt;
    }

    setTrafficDensity(level) {
        this.trafficDensity = level;
        this.respawnTraffic(); // Re-spawn cars with new density
    }

    setVisibility(level) {
        if (!this.scene.fog) return;
        if (level === 'Low') {
            this.scene.fog.near = 5;
            this.scene.fog.far = 25;
        } else {
            // Reset based on weather
            this.setWeather(this.weatherType);
        }
    }

    createParticles(type) {
        const count = 5000;
        const geo = new THREE.BufferGeometry();
        const pos = [];
        const vel = [];

        for (let i = 0; i < count; i++) {
            pos.push((Math.random() - 0.5) * 100); // x
            pos.push(Math.random() * 60); // y
            pos.push((Math.random() - 0.5) * 100); // z

            vel.push(0);
            vel.push(type === 'rain' ? -0.5 - Math.random() : -0.1 - Math.random() * 0.1); // vy
            vel.push(0);
        }

        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));

        const mat = new THREE.PointsMaterial({
            color: type === 'rain' ? 0xaaaaaa : 0xffffff,
            size: type === 'rain' ? 0.1 : 0.3,
            transparent: true,
            opacity: 0.8
        });

        this.particleSystem = new THREE.Points(geo, mat);
        this.particleSystem.userData = { velocities: vel, type: type };
        this.scene.add(this.particleSystem);
    }

    updateParticles() {
        if (!this.particleSystem) return;
        const positions = this.particleSystem.geometry.attributes.position.array;
        const vels = this.particleSystem.userData.velocities;

        for (let i = 1; i < positions.length; i += 3) {
            positions[i] += vels[i]; // y += vy
            if (positions[i] < 0) {
                positions[i] = 60; // reset to top
            }
        }
        this.particleSystem.geometry.attributes.position.needsUpdate = true;
    }

    getSpawnRate() {
        switch (this.trafficDensity) {
            case 'Low': return 0.005;
            case 'Normal': return 0.015;
            case 'High': return 0.04;
            default: return 0.015;
        }
    }

    createLabel(position, text) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        
        // Dynamic width based on text length to prevent clipping
        // Tamil/Telugu usually need more width
        const isNonEnglish = /[\u0B80-\u0BFF\u0C00-\u0C7F]/.test(text);
        const baseWidth = isNonEnglish ? 450 : 300;
        const width = Math.max(baseWidth, context.measureText(text).width + 60);
        
        canvas.width = width; 
        canvas.height = 128;
        
        context.fillStyle = 'black';
        context.roundRect ? context.roundRect(10, 10, width - 20, 108, 20) : context.fillRect(10, 10, width - 20, 108);
        context.fill();
        context.fillStyle = 'white';
        context.font = 'bold 36px Arial';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(text, width / 2, 64);
        
        const texture = new THREE.CanvasTexture(canvas);
        const material = new THREE.SpriteMaterial({ map: texture });
        const sprite = new THREE.Sprite(material);
        sprite.position.copy(position);
        
        // Scale sprite based on aspect ratio
        const scaleX = (width / 120); // Normalized scale
        sprite.scale.set(scaleX, 1, 1);
        this.scene.add(sprite);
        return sprite;
    }

    createZebraCrossing() {
        const stripeGeo = new THREE.PlaneGeometry(1.5, 5);
        const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        for (let i = 0; i < 11; i++) {
            const stripe = new THREE.Mesh(stripeGeo, stripeMat);
            stripe.rotation.x = -Math.PI / 2;
            stripe.position.set(-11 + (i * 2.2), 0.02, 4);
            this.scene.add(stripe);
        }
    }

    createLaneMarkings() {
        const roadLength = 300;
        const dashSize = 2;
        const gapSize = 4; // dash + gap = 6
        const numDashes = roadLength / 6;

        const dashGeo = new THREE.PlaneGeometry(0.3, dashSize);
        const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); // White dashed

        const createLine = (x) => {
            const lineGroup = new THREE.Group();
            for (let i = 0; i < numDashes; i++) {
                const mesh = new THREE.Mesh(dashGeo, dashMat);
                mesh.rotation.x = -Math.PI / 2;
                mesh.position.set(x, 0.02, -roadLength / 2 + (i * 6));
                lineGroup.add(mesh);
            }
            this.scene.add(lineGroup);
        };

        // Dashed Lane Dividers
        createLine(-6.5);
        createLine(6.5);

        // Center Line (Double Solid)
        const centerGeo = new THREE.PlaneGeometry(0.2, roadLength);
        const centerMat = new THREE.MeshBasicMaterial({ color: 0xFFD700 }); // Yellow

        const center1 = new THREE.Mesh(centerGeo, centerMat);
        center1.rotation.x = -Math.PI / 2;
        center1.position.set(-0.2, 0.02, 0);
        this.scene.add(center1);

        const center2 = new THREE.Mesh(centerGeo, centerMat);
        center2.rotation.x = -Math.PI / 2;
        center2.position.set(0.2, 0.02, 0);
        this.scene.add(center2);
    }

    createStopLines() {
        // Stop lines at intersections
        const stopLineMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            metalness: 0.1,
            roughness: 0.8
        });

        // Stop line dimensions
        const lineWidth = 0.6; // Slightly thicker
        const lineLength = 12.5; // Shortened to not cross center median (15 was too wide)

        // Left side stop lines (for lanes moving in -Z direction)
        // Center of left lanes is approx -6.5. 
        // With length 12.5, it spans -0.25 to -12.75
        const leftStopGeo = new THREE.PlaneGeometry(lineLength, lineWidth);
        const leftStop = new THREE.Mesh(leftStopGeo, stopLineMat);
        leftStop.rotation.x = -Math.PI / 2;
        leftStop.position.set(-6.75, 0.03, 10);
        this.scene.add(leftStop);

        // Right side stop lines (for lanes moving in +Z direction)
        // Center of right lanes is approx 6.5.
        // With length 12.5, it spans 0.25 to 12.75
        const rightStopGeo = new THREE.PlaneGeometry(lineLength, lineWidth);
        const rightStop = new THREE.Mesh(rightStopGeo, stopLineMat);
        rightStop.rotation.x = -Math.PI / 2;
        rightStop.position.set(6.75, 0.03, -2);
        this.scene.add(rightStop);

        // Add "STOP" text on road
        // Left side (readable from +Z looking -Z)
        this.createRoadText("STOP", -6.5, 12, 0xffffff);

        // Right side (readable from -Z looking +Z) - Needs rotation
        this.createRoadText("STOP", 6.5, -4, 0xffffff, Math.PI);
    }

    createRoadText(text, x, z, color, rotationZ = 0) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = 256;
        canvas.height = 128;
        context.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
        context.font = 'bold 80px Arial';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(text, 128, 64);

        const texture = new THREE.CanvasTexture(canvas);
        const material = new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            opacity: 0.9
        });

        const textGeo = new THREE.PlaneGeometry(3, 1.5);
        const textMesh = new THREE.Mesh(textGeo, material);
        textMesh.rotation.x = -Math.PI / 2;
        textMesh.rotation.z = rotationZ; // Apply rotation
        textMesh.position.set(x, 0.04, z);
        this.scene.add(textMesh);
    }

    startCrossingSequence() {
        if (this.state !== 'IDLE') return;
        this.state = 'WAITING_FOR_LIGHT';
        setTimeout(() => { if (this.state !== 'IDLE') this.setTrafficLights('YELLOW'); }, 1000);
        setTimeout(() => { if (this.state !== 'IDLE') this.setTrafficLights('RED'); }, 3000);
        setTimeout(() => { if (this.state !== 'IDLE') { this.setPedestrianLight('WALK'); this.beginCrossingPhase(); } }, 4000);
    }

    setTrafficLights(state) {
        this.trafficLights.forEach(l => l.setState(state, l.pedState));
    }

    setPedestrianLight(state) {
        this.trafficLights.forEach(l => {
            l.pedState = state;
            l.setState(l.state, state);
        });
    }

    beginCrossingPhase() {
        this.state = 'CROSSING';
        this.timeLeft = 30;
        this.crossingStartTime = Date.now();
        this.uiHandler.updateMessage(this.lang?.walk || "WALK! (Hold Space/Arrow keys)", "lime");
    }

    update(dt) {
        // Particles
        this.updateParticles();

        // --- CINEMATIC FAIL SEQUENCE ---
        if (this.state === 'FAIL_SEQUENCE') {
            this.updateCinematicFail(dt);
            return;
        }

        if (this.state === 'FAILED') return;

        // STANDARD LOOP
        this.cars.forEach(car => {
            let shouldStop = false;
            let targetSpeed = car.baseSpeed;

            const currentZ = car.group.position.z;

            let stopLineZ;
            let isApproaching;

            if (car.direction === 1) {
                stopLineZ = -2.0;
                isApproaching = currentZ < stopLineZ + 0.5;
            } else {
                stopLineZ = 10.0;
                isApproaching = currentZ > stopLineZ - 0.5;
            }

            const distToStopLine = Math.abs(currentZ - stopLineZ);

            if (this.mainLight.state === 'RED' || this.mainLight.state === 'YELLOW') {
                if (isApproaching) {
                    if (this.mainLight.state === 'RED') {
                        // Offset for car length (2.1) + small buffer (0.4) = 2.5
                        const stopOffset = 2.5;
                        let distToTarget;

                        if (car.direction === 1) {
                            // Moving +Z. Stop at (stopLineZ - offset)
                            distToTarget = (stopLineZ - stopOffset) - currentZ;
                        } else {
                            // Moving -Z. Stop at (stopLineZ + offset)
                            distToTarget = currentZ - (stopLineZ + stopOffset);
                        }

                        // If we are approaching and close enough to care
                        if (distToTarget < 35 && distToTarget > -0.5) {
                            // Smooth braking: speed proportional to distance (Factor 1.5 for natural deceleration)
                            targetSpeed = Math.min(car.baseSpeed, Math.max(0, distToTarget * 1.5));

                            // Final hard stop when very close to ensure we don't drift past
                            if (distToTarget < 0.1) {
                                shouldStop = true;
                                car.speed = 0;
                                // Force exact position to prevent micro-drifting
                                if (car.direction === 1) car.group.position.z = stopLineZ - stopOffset;
                                else car.group.position.z = stopLineZ + stopOffset;
                            }
                        }
                    } else {
                        targetSpeed = car.baseSpeed * 0.4;
                    }
                }
            }

            this.cars.forEach(otherCar => {
                if (car !== otherCar && Math.abs(car.laneX - otherCar.laneX) < 1) {
                    let d;
                    if (car.direction === 1) {
                        d = otherCar.group.position.z - car.group.position.z;
                    } else {
                        d = car.group.position.z - otherCar.group.position.z;
                    }
                    if (d > 0 && d < 12) {
                        shouldStop = true;
                    }
                }
            });

            if (shouldStop) {
                car.speed = Math.max(0, car.speed - 40 * dt);
                car.stop();
            } else {
                if (car.speed < targetSpeed) {
                    car.speed = Math.min(targetSpeed, car.speed + 15 * dt);
                } else {
                    car.speed = Math.max(targetSpeed, car.speed - 20 * dt);
                }
                car.go();
            }

            car.update(dt);

            // Recycling with Density Logic
            // Higher density = smaller random gap
            let gapBase = 20;
            if (this.trafficDensity === 'High') gapBase = 12;
            if (this.trafficDensity === 'Low') gapBase = 50;

            if (car.direction === 1 && car.group.position.z > 150) {
                car.group.position.z = -150 - Math.random() * gapBase;
                car.speed = car.baseSpeed;
            } else if (car.direction === -1 && car.group.position.z < -150) {
                car.group.position.z = 150 + Math.random() * gapBase;
                car.speed = car.baseSpeed;
            }
        });

        // Manual Walk
        const walkSpeed = 5.0;
        let isMoving = false;

        // Lock controls if finished or failing
        if (this.state !== 'FAIL_SEQUENCE' && this.state !== 'SUCCESS') {
            if (this.keys.up) {
                const dir = new THREE.Vector3(1, 0, 0);
                this.student.group.position.add(dir.multiplyScalar(walkSpeed * dt));
                isMoving = true;
                this.student.group.rotation.y = Math.PI / 2; // Face Right
            }
            if (this.keys.down) {
                const dir = new THREE.Vector3(-1, 0, 0);
                this.student.group.position.add(dir.multiplyScalar(walkSpeed * dt));
                isMoving = true;
                this.student.group.rotation.y = -Math.PI / 2; // Face Left
            }
        }


        // --- MISTAKE DETECTION (Crossing on Red) ---
        // Road area is roughly X between -12 and 12
        if (this.state !== 'SUCCESS' && this.state !== 'FAILED' && this.state !== 'FAIL_SEQUENCE') {
            const isOnRoad = this.student.group.position.x > -12 && this.student.group.position.x < 12;
            const isRed = this.mainLight.pedState === 'DONT_WALK';

            if (isOnRoad && isRed && !this.mistakeNotified) {
                this.crossedOnRed = true;
                this.mistakeNotified = true;
                this.onEvent('mistake');
            }
        }

        this.student.update(dt, isMoving);

        // --- MANUAL CAMERA CONTROL ---
        if (this.state !== 'FAIL_SEQUENCE') {
            if (this.controls && this.student) {
                // Initialize lastStudentPos if needed (first frame)
                if (!this.lastStudentPos) {
                    this.lastStudentPos = this.student.group.position.clone();
                }

                // Calculate movement delta
                const currentPos = this.student.group.position;
                const delta = currentPos.clone().sub(this.lastStudentPos);

                // Update controls target to match new student position (central height)
                this.controls.target.set(currentPos.x, 1.3, currentPos.z);
                this.controls.update();

                // Update last pos
                this.lastStudentPos.copy(currentPos);
            }
        }


        if (this.student.group.position.x > 13 && this.state !== 'SUCCESS') {
            this.state = 'SUCCESS';

            // Calculate crossing time
            const crossingTime = ((Date.now() - this.crossingStartTime) / 1000).toFixed(1);

            // Create enhanced success message
            const t = this.lang || { successExcellent: "🎉 EXCELLENT! 🎉", successPerfect: "✅ Perfect Safe Crossing!", successWarning: "⚠️ Warning: Crossed on Red Light", safetyScore: "Safety Score: ", timeLabel: "⏱️ Time: " };
            
            let successMsg = t.successExcellent + "\n";
            if (this.crossedOnRed) {
                successMsg += t.successWarning + "\n";
                successMsg += t.safetyScore + "6/10\n";
            } else {
                successMsg += t.successPerfect + "\n";
                successMsg += t.safetyScore + "10/10\n";
            }
            successMsg += `${t.timeLabel}${crossingTime}s`;

            this.uiHandler.updateMessage(successMsg, this.crossedOnRed ? "orange" : "lime");
            this.setTrafficLights('GREEN');
            this.setPedestrianLight('DONT_WALK');
            this.onEvent('success', { crossedOnRed: this.crossedOnRed });
            this.confetti.trigger(this.student.group.position);
        }

        if (this.state === 'CROSSING') {
            this.timeLeft -= dt;
            const walkText = this.lang?.walk || "WALK!";
            this.uiHandler.updateMessage(`${walkText} ${Math.ceil(this.timeLeft)}s`, "lime");
            if (this.timeLeft <= 0) {
                this.handleFailure();
            }
        }

        // --- Collision Logic (Extended Range for Cinematic) ---
        this.cars.forEach(car => {
            const carPos = car.group.position;
            const stuPos = this.student.group.position;
            // X width 1.3 (+/- 0.65). Z distance extended to 5.0 to catch approach
            if (Math.abs(carPos.x - stuPos.x) < 1.3 && Math.abs(carPos.z - stuPos.z) < 6.0) {
                // Check if actually approaching (Z dir)
                const toCar = carPos.clone().sub(stuPos);
                // Dot product to see if car facing student?
                // Simple physics: If moving +Z, car.z should be < stu.z.
                // If moving -Z, car.z should be > stu.z.
                let isDanger = false;
                if (car.direction === 1 && car.group.position.z < stuPos.z) isDanger = true;
                if (car.direction === -1 && car.group.position.z > stuPos.z) isDanger = true;

                if (isDanger) this.triggerFailSequence(car);
            }
        });

        this.confetti.update(dt);
    }

    triggerFailSequence(car) {
        if (this.state === 'FAILED' || this.state === 'FAIL_SEQUENCE') return;

        this.state = 'FAIL_SEQUENCE';
        this.targetCar = car;
        this.failAnimTime = 0;

        // Notify AI
        this.onEvent('crash', {
            reason: "Hit by a car",
            advice: "Always look both ways and wait for cars to stop completely."
        });

        // Initial control disable
        this.controls.enabled = false;

        // INSTANT DRIVER POV CUT (Reference Image Style)
        const driverOffset = new THREE.Vector3(0, 2.2, 0); // High enough to see over 'hood'
        const driverPos = car.group.position.clone().add(driverOffset);

        this.camera.position.copy(driverPos);
        this.camera.lookAt(this.student.group.position.clone().add(new THREE.Vector3(0, 1.3, 0))); // Look at student head/chest

        this.uiHandler.updateMessage("", "transparent"); // clear msgs
    }

    updateCinematicFail(dt) {
        this.failAnimTime += dt; // Track time

        // Realistic Speed
        const slowDt = dt;

        // 1. Move Car
        this.targetCar.update(slowDt);

        // 2. Keep Camera at Driver Position (Moving with Car)
        const driverOffset = new THREE.Vector3(0, 2.2, 0);
        this.camera.position.copy(this.targetCar.group.position.clone().add(driverOffset));
        this.camera.lookAt(this.student.group.position.clone().add(new THREE.Vector3(0, 1.3, 0)));

        // 3. Check for "Impact" / Final Stop
        const carPos = this.targetCar.group.position;
        const stuPos = this.student.group.position;

        // Fail if close OR if time exceeds 1.5s (fallback)
        if (Math.abs(carPos.z - stuPos.z) < 3.0 || this.failAnimTime > 1.5) {
            this.finishFail();
        }
    }

    finishFail() {
        this.state = 'FAILED';
        // Freeze everything
        this.cars.forEach(c => c.speed = 0);

        // Determine specific feedback
        let reason = "You stepped in front of a moving vehicle!";
        let advice = "Always wait for the Green signal and check for cars.";

        if (this.mainLight.pedState === 'DONT_WALK') {
            reason = "You crossed while the Signal was RED.";
            advice = "Never cross when the pedestrian signal is Red, even if the road looks clear.";
        } else {
            reason = "You didn't look properly while crossing.";
            advice = "Even when Green, always look Right then Left (for LHT) to ensure cars are stopping.";
        }

        // Show Modal (No auto reset)
        if (this.uiHandler.showCrashModal) {
            this.uiHandler.showCrashModal(reason, advice);
        }
    }

    handleFailure() {
        if (this.state !== 'FAILED') {
            const timeUpText = this.currentLang === 'ta' ? "நேரம் முடிந்தது! போக்குவரத்து நகர்கிறது." : (this.currentLang === 'te' ? "సమయం ముగిసింది! ట్రాఫిక్ కదులుతోంది." : "Time's Up! Traffic Moving.");
            this.uiHandler.updateMessage(timeUpText, "red");
            this.setTrafficLights('GREEN');
            this.setPedestrianLight('DONT_WALK');
        }
    }

    setLanguage(lang, t) {
        this.currentLang = lang;
        this.lang = t;

        // Update Road Labels
        if (this.pressToCrossLabel) {
            this.scene.remove(this.pressToCrossLabel);
            this.pressToCrossLabel = this.createLabel(this.mainLight.group.position.clone().add(new THREE.Vector3(0, 2.5, 0)), t.pressToCross);
        }

        // Update STOP text on road
        // We'll need to remove and recreate them. 
        // For simplicity in this session, I'll just clear and recreate them.
        this.scene.children.filter(c => c.type === 'Mesh' && c.material && c.material.map && c.material.transparent).forEach(c => {
            // This is a bit risky but we can check position
            if (c.position.y === 0.04) this.scene.remove(c);
        });

        const stopColor = 0xffffff;
        const stopText = lang === 'ta' ? "நில்" : (lang === 'te' ? "ఆగు" : "STOP");
        this.createRoadText(stopText, -6.5, 12, stopColor);
        this.createRoadText(stopText, 6.5, -4, stopColor, Math.PI);
    }

    reset() {
        this.state = 'IDLE';
        this.timeLeft = 0;
        // this.uiHandler.hideOverlay(); // Main handled by Restart click
        this.uiHandler.updateMessage("", "transparent");

        this.setTrafficLights('GREEN');
        this.setPedestrianLight('DONT_WALK');

        this.crossedOnRed = false;
        this.mistakeNotified = false;

        this.student.group.position.set(-13, 0, 4);
        this.camera.position.set(-18, 6, 8);
        this.controls.target.set(-13, 1.3, 4);
        this.controls.update();

        this.keys.up = false;
        this.keys.down = false;

        this.respawnTraffic();
    }

    handleClick(intersects) {
        if (this.state === 'IDLE') {
            const hit = intersects.find(i => i.object.name === 'CrossButton');
            if (hit) {
                this.startCrossingSequence();
            }
        }
    }

    createUrbanEnvironment() {
        const buildingCount = 40; // Total buildings

        // Building type materials
        const concreteMat = new THREE.MeshStandardMaterial({
            color: 0x9a9a9a,
            metalness: 0.1,
            roughness: 0.8
        });

        const brickMat = new THREE.MeshStandardMaterial({
            color: 0x8b4726,
            metalness: 0.0,
            roughness: 0.9
        });

        const glassFacadeMat = new THREE.MeshStandardMaterial({
            color: 0x4a6fa5,
            metalness: 0.7,
            roughness: 0.2
        });

        // Generate buildings for both sides (Left and Right)
        const generateSide = (side) => {
            const count = buildingCount / 2;
            for (let i = 0; i < count; i++) {
                const width = 8 + Math.random() * 12;
                const height = 15 + Math.random() * 40;
                const depth = 8 + Math.random() * 12;

                // Choose building type
                const buildingType = Math.random();
                let buildingMat;
                if (buildingType < 0.4) {
                    buildingMat = concreteMat; // Office
                } else if (buildingType < 0.7) {
                    buildingMat = brickMat; // Residential
                } else {
                    buildingMat = glassFacadeMat; // Modern office
                }

                // Main building body
                const geo = new THREE.BoxGeometry(width, height, depth);
                const building = new THREE.Mesh(geo, buildingMat);

                // Position buildings
                // side is 1 (Right) or -1 (Left)
                const x = side * (32 + Math.random() * 25);
                const z = (Math.random() - 0.5) * 450;

                building.position.set(x, height / 2, z);
                building.castShadow = true;
                building.receiveShadow = true;
                this.scene.add(building);

                // Add architectural details
                this.addBuildingDetails(building, width, height, depth, buildingType);
            }
        };

        generateSide(-1); // Left side
        generateSide(1);  // Right side
    }

    addBuildingDetails(building, w, h, d, buildingType) {
        // Window frame material
        const frameMat = new THREE.MeshStandardMaterial({
            color: 0x2a2a2a,
            metalness: 0.3,
            roughness: 0.7
        });

        // Window glass material
        const glassMatLit = new THREE.MeshStandardMaterial({
            color: 0xffffcc,
            emissive: 0xffff88,
            emissiveIntensity: 0.4,
            metalness: 0.1,
            roughness: 0.3
        });

        const glassMatDark = new THREE.MeshStandardMaterial({
            color: 0x1a1a1a,
            metalness: 0.8,
            roughness: 0.2
        });

        // WINDOWS WITH FRAMES
        const windowWidth = 1.2;
        const windowHeight = 1.5;
        const frameDepth = 0.15;

        for (let yLevel = 4; yLevel < h - 4; yLevel += 4) {
            // Front & Back windows
            const xCount = Math.floor(w / 3);
            for (let i = 0; i < xCount; i++) {
                const xPos = (i - xCount / 2 + 0.5) * 2.8;

                // Front windows
                if (Math.random() < 0.7) {
                    this.createWindowWithFrame(building, xPos, yLevel - h / 2, d / 2,
                        windowWidth, windowHeight, frameDepth, frameMat,
                        Math.random() < 0.6 ? glassMatLit : glassMatDark, 'front');
                }

                // Back windows
                if (Math.random() < 0.6) {
                    this.createWindowWithFrame(building, xPos, yLevel - h / 2, -d / 2,
                        windowWidth, windowHeight, frameDepth, frameMat,
                        Math.random() < 0.4 ? glassMatLit : glassMatDark, 'back');
                }
            }

            // Side windows
            const zCount = Math.floor(d / 3);
            for (let i = 0; i < zCount; i++) {
                const zPos = (i - zCount / 2 + 0.5) * 2.8;

                // Left windows
                if (Math.random() < 0.6) {
                    this.createWindowWithFrame(building, -w / 2, yLevel - h / 2, zPos,
                        windowWidth, windowHeight, frameDepth, frameMat,
                        Math.random() < 0.5 ? glassMatLit : glassMatDark, 'left');
                }

                // Right windows
                if (Math.random() < 0.6) {
                    this.createWindowWithFrame(building, w / 2, yLevel - h / 2, zPos,
                        windowWidth, windowHeight, frameDepth, frameMat,
                        Math.random() < 0.5 ? glassMatLit : glassMatDark, 'right');
                }
            }
        }

        // ROOFTOP DETAILS
        const roofY = h / 2;

        // AC Units
        const acCount = 2 + Math.floor(Math.random() * 4);
        const acMat = new THREE.MeshStandardMaterial({
            color: 0x666666,
            metalness: 0.4,
            roughness: 0.6
        });

        for (let i = 0; i < acCount; i++) {
            const acGeo = new THREE.BoxGeometry(1.2, 0.8, 0.9);
            const ac = new THREE.Mesh(acGeo, acMat);
            ac.position.set(
                (Math.random() - 0.5) * (w - 2),
                roofY + 0.4,
                (Math.random() - 0.5) * (d - 2)
            );
            ac.castShadow = true;
            building.add(ac);
        }

        // Antennas
        if (Math.random() < 0.6) {
            const antennaGeo = new THREE.CylinderGeometry(0.08, 0.08, 3 + Math.random() * 4, 8);
            const antennaMat = new THREE.MeshStandardMaterial({
                color: 0xcccccc,
                metalness: 0.8,
                roughness: 0.3
            });
            const antenna = new THREE.Mesh(antennaGeo, antennaMat);
            antenna.position.set(
                (Math.random() - 0.5) * (w - 1),
                roofY + antenna.geometry.parameters.height / 2,
                (Math.random() - 0.5) * (d - 1)
            );
            building.add(antenna);
        }

        // Water tank (for some buildings)
        if (Math.random() < 0.3) {
            const tankGeo = new THREE.CylinderGeometry(1.5, 1.5, 2, 16);
            const tankMat = new THREE.MeshStandardMaterial({
                color: 0x888888,
                metalness: 0.6,
                roughness: 0.4
            });
            const tank = new THREE.Mesh(tankGeo, tankMat);
            tank.position.set(0, roofY + 1, 0);
            tank.castShadow = true;
            building.add(tank);
        }

        // BUILDING ENTRANCE (Ground level)
        if (buildingType < 0.7) { // Not for glass facades
            const doorGeo = new THREE.BoxGeometry(2, 3, 0.2);
            const doorMat = new THREE.MeshStandardMaterial({
                color: 0x3a2a1a,
                metalness: 0.2,
                roughness: 0.7
            });
            const door = new THREE.Mesh(doorGeo, doorMat);
            door.position.set(0, -h / 2 + 1.5, d / 2 + 0.1);
            building.add(door);

            // Awning
            const awningGeo = new THREE.BoxGeometry(3, 0.1, 1.5);
            const awningMat = new THREE.MeshStandardMaterial({
                color: 0x8b0000,
                metalness: 0.1,
                roughness: 0.8
            });
            const awning = new THREE.Mesh(awningGeo, awningMat);
            awning.position.set(0, -h / 2 + 3.2, d / 2 + 0.8);
            building.add(awning);
        }

        // BUILDING TRIM (Top edge)
        const trimGeo = new THREE.BoxGeometry(w + 0.4, 0.6, d + 0.4);
        const trimMat = new THREE.MeshStandardMaterial({
            color: 0x555555,
            metalness: 0.2,
            roughness: 0.7
        });
        const trim = new THREE.Mesh(trimGeo, trimMat);
        trim.position.set(0, h / 2 - 0.3, 0);
        building.add(trim);
    }

    createWindowWithFrame(building, x, y, z, width, height, depth, frameMat, glassMat, side) {
        // Window frame
        const frameGeo = new THREE.BoxGeometry(width + 0.2, height + 0.2, depth);
        const frame = new THREE.Mesh(frameGeo, frameMat);

        // Window glass
        const glassGeo = new THREE.PlaneGeometry(width, height);
        const glass = new THREE.Mesh(glassGeo, glassMat);

        // Position based on side
        if (side === 'front') {
            frame.position.set(x, y, z);
            glass.position.set(x, y, z + depth / 2 + 0.01);
        } else if (side === 'back') {
            frame.position.set(x, y, z);
            glass.position.set(x, y, z - depth / 2 - 0.01);
            glass.rotation.y = Math.PI;
        } else if (side === 'left') {
            frame.position.set(x, y, z);
            glass.position.set(x - depth / 2 - 0.01, y, z);
            glass.rotation.y = -Math.PI / 2;
        } else if (side === 'right') {
            frame.position.set(x, y, z);
            glass.position.set(x + depth / 2 + 0.01, y, z);
            glass.rotation.y = Math.PI / 2;
        }

        building.add(frame);
        building.add(glass);
    }

    createStreetProps() {
        const propCount = 12;
        for (let i = 0; i < propCount; i++) {
            const z = (i / (propCount - 1)) * 400 - 200;
            this.createStreetLamp(-12.5, z, Math.PI);
            this.createStreetLamp(12.5, z, 0);
        }
    }

    createStreetLamp(x, z, rot) {
        const lamp = new THREE.Group();

        const poleGeo = new THREE.CylinderGeometry(0.1, 0.15, 7, 8);
        const poleMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.y = 3.5;
        lamp.add(pole);

        const headGeo = new THREE.BoxGeometry(1.2, 0.2, 0.4);
        const head = new THREE.Mesh(headGeo, poleMat);
        head.position.set(0.5, 7, 0);
        lamp.add(head);

        const bulbGeo = new THREE.BoxGeometry(0.8, 0.1, 0.3);
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffaa });
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(0.6, 6.9, 0);
        lamp.add(bulb);

        lamp.position.set(x, 0, z);
        lamp.rotation.y = rot;
        this.scene.add(lamp);
    }
}
