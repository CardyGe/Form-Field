/**
 * Which settings belong together, for the rack: each device's settings stand in named groups, always in this order, so a
 * hand learns where they are. A setting not named here falls to its section's group. Pure.
 */
import { isInstrument } from '../core/instruments';
import type { Layer, ParameterDefinition } from '../shared/types';
import { effectOf, shortName, type DeviceId } from './dials';

/** What the newer instruments share comes after each one's own groups, joining a group of the same name. */
const SHARED = 'Field=scale rotation stretch twist warp warpScale backgroundOpacity|Motion=phrase motion cycles travel flowDirection organic eddyScale phaseOffset delaySpread delayShape pause|Light=lightAngle lightHeight fillLight roughness anisotropy sheenAngle clearcoat';

const INSTRUMENT_GROUPS: Partial<Record<Layer['kind'], string>> = {
  surface: 'Pattern=style variant scale warp detail roundness density stretch turbulence rotation centerX centerY|Opening=foldShape foldSize foldStretch foldTilt foldX foldY foldSeparation foldCurve foldPitch|Path=foldPath foldPathAmount foldPathCycles|Inner=foldInnerFlow foldInnerStretch foldSpacing foldPinch foldDirection|Morph=foldMorphTime foldMorphHold foldMorphAngle foldMorphBeat|Motion=cycles delaySpread delayShape pause|Colour=offset reveal foldPhase contrast iridescence|Light=relief lightAngle bandLight threads roughness softness anisotropy sheenAngle foldBrightness foldRimLight foldSatin foldSatinAngle foldRollOff',
  sculpture: 'Form=form fold twist stretch lobes thickness opening curl foldFrequency asymmetry ridges ridgeScale foilBody foilWidth|Copies=sculptCopies sculptGap sculptLag|Lines=sculptLines sculptLineCount sculptLineWidth sculptLineTwist sculptLineRun|Motion=breath sculptSwell sculptRoll spin cycles foilMotion foilFlow foilDirection foilGather foilTravel foilDelay foilHold|Colour=sculptBands sculptCycle sculptBackdrop foilColourTravel foilDispersion foilGrey foilBackground foilBackgroundAngle|Light=lightPower lightAngle sculptLight shadowStrength shadowSoftness|Surface=roughness metallic clearcoat sheen iridescence filmScale foilOptics foilSparkle foilHighlightWidth|View=zoom cameraYaw cameraPitch',
  fractal: 'Shape=style variant scale detail fold symmetry twist swirl radial boxScale boxRadius juliaReal juliaImag lens melt lineWidth depth|Motion=evolution morph travel zoomFlight cycles dance autoTravel position|Colour=colorMode colorMix colorSteps offset density colorRun outside|Light=glow neon contrast relief depthLight lightAngle roughness trap afterglow reveal cutout quality|View=zoom cameraYaw cameraPitch focalX focalY approach flySway passage bank',
  kaleidoscope: 'Mirrors=group sectors cell|Spiral=spiral spiralA spiralB spiralScale|Source=input motif motifScale lineWidth sourceX sourceY sourceScale sourceTurn sourceDrift|Bend=twist lens melt warpIn warpOut|Motion=cycles zoomCycles morphTo morphs',
  super8: 'Paint=mode scale steps coverage erosion rotation fullFrame|Texture=texture textureScale roughness bleed substrate|Motion=travel cycles filmFps emulsion|Feedback=feedback feedbackSpacing feedbackZoom feedbackRotation|Film=scratches grain dust hair flicker weave colorFade|Light=lampLight lightLeak halation vignette lensSoftness|Gate=gateMode gateInset gateRoundness sprockets frameLines pullDown reelLoops|Shutter=shutter shutterBlades rollAmount rollBands rollOrigin rollSmear',
  oil: 'Pools=layout poolSize coverage cellSize cellComplexity deformation|Lens=lensSize lensAspect lensDepth dome lift|Motion=travel relativeRotation drag cycles|Colour=ink dispersion iridescence filaments substrate|Glass=thickness refraction wetness caustics|Light=lightAngle shadow anisotropy sheenAngle softness grain quality',
  liquid: 'Cells=scale sizeRange density crowding dimple merge floaters|Press=press pressRadius pressX pressY pressPulse|Motion=cycles drift warp breathing shimmer|Light=dropLight rim outline thickness refraction|Depth=farLayer farBlur focus|Colour=wash vein fringe backgroundOpacity vignette grain',
  scope: 'Figure=scopeMode figure figureB overtones radius tilt ring sway fillFrame|Signal=wiggle wiggleFrequency wiggleBursts|Traces=traces traceSpread traceNest|Dashes=dash dashCount dashLength dashSpeed|Ember=emberOpening emberTurbulence emberPulse emberRings emberHeat emberSparks emberDensity emberOuter emberPhrases emberRest|Smoke=emberSmoke emberSmokeStyle emberSmokeOrigin emberSmokeSpread emberSmokeCurl emberSmokeResponse emberSmokeLift emberSmokeLife emberSmokeBody emberSmokeDetail emberSmokeLight|Motion=cycles drift morph hold float tumbleX tumbleY|Beam=beamWidth intensity halo bloom bloomSize fringe hueDrift depthFade afterglow',
  smokecloud: 'Form=cloudSize cloudCore cloudRing cloudChannels cloudOuter|Smoke=cloudSmoke cloudSoftness cloudLife cloudTurbulence cloudShear cloudPlumes|Beat=cloudPunch cloudBeats cloudResponse|Light=cloudLighting cloudSparkle',
  morphogen: 'Macros=growth chaos density liquid heat prism warp impact|Stripes=wavelength drive asymmetry alignment forkRate lineSharp|Flow=fieldType fieldMix centreX centreY spiral curlAmount curlScale fieldDrift|Form=formType formX formY formSize formSoft refraction formWavelength orbit|Motion=speed flowSpeed surge shimmer breathing travel freezeFloor|Colour=palette colourShift colourZones irid filmNm filmVary filmIor chroma|Light=depth bevel lightAngle envRotate roughness metal clearcoat bloom grain quality',
  orbital: 'Pieces=orbitPiece orbitCount orbitSize orbitMinimum orbitScatter orbitAspect orbitAccent orbitCap orbitRim|Layout=orbitLayout orbitArms orbitRadius orbitOpening orbitTwist orbitDepth orbitLobeWidth|Motion=orbitMotion orbitAmount orbitRate orbitTurns orbitCycles orbitRoll orbitPlayback orbitSpinMode orbitSpinRate orbitPhrasing orbitPhraseSeconds|Wave=orbitSpread orbitOrder orbitEase|Morph=orbitMorph orbitMorphStagger orbitRecall orbitPaletteTime|Colour=orbitColourMode orbitColourOffset orbitColourBlend orbitColourRate orbitColourCycles|Background=orbitBackdrop orbitBackgroundMix orbitBackgroundRate orbitBackgroundCycles orbitPatternSize orbitPatternContrast orbitPatternAngle orbitPatternFocus orbitPaletteLink orbitPatternLink|Light=orbitLight orbitFinish orbitShadowModel orbitShadows orbitSoftness orbitFilmStrength orbitFilmThickness orbitCleanDetail|Fade=orbitFade orbitFadeIn orbitFadeTime orbitFadeTarget|View=orbitCamera orbitFraming orbitHeading orbitSafeMargin',
  graphic: 'Pattern=style variant size stretch centerX centerY orientation gap roundness patAcross|Material=patMade patRelief patLift patLayers patLayerShift patRipple patMix|Layout=patLayout patAround patFly|Petals=patPetals patPetalWidth patStep patOpen|Columns=columns widthScatter gutter amplitude waveCount|Rings=circleCount radius innerRadius ringWidth orbit coil coilDepth|Tiles=tileResolution tileArea tileGap fill contourSpacing contourDuty|Cells=cellMinimum cellFrames cellInset cellRim cellGrain|Wave=sweep sweepAngle sweepWidth sweepSpread shrink rounding|Spiral=glyphCount spacing angularStep twistDepth|Shape=profile glyphSize growth profileAngle|Path=pathLength pathWidth hollow pathResolution corners reveal hold direction bias|Motion=motion cycles turns breathing phaseOffset delaySpread delayShape pause|Colour=colorBalance colorOffset colorDensity colorDrift softness stroke backgroundOpacity cellColourLead|Light=cellMetallic cellIridescence cellRoughness cellLightAngle cellLightTravel cellLightField cellLightLayout cellLightCycles cellAudioAmount cellAudioSource',
  livingink: 'Growth=pattern branching flow development seedCoverage surfaceHole simulationQuality|Pigment=inkMode pigment relief pigmentCarry edgeSoftness edgeInk ageColour|Motion=phrase motion cycles travel loopReturn',
  relief: 'Pieces=reliefMode columns panelMix depth bevel roundness gap stagger panelView|Hinge=axis opening hingeBias phaseSpread|Move=panelMove panelWave waveCount|Colour=panelLight panelBands panelCycle panelGlow|Light=shadow',
  resonance: 'Figure=modeA modeB modalBlend radialMix harmonic figureSym sequence snap|Sand=bandWidth grains grainSize nodalSoftness sandScatter sandGlow sandCycle|Plate=fill plateGlow plateRipple relief',
  glitchtunnel: 'Tunnel=source boxSize boxRound rim edge vanishX vanishY lens fade|Glitch=glitch split pixelSize blocks streaks streakAxis melt|Colour=punch crush hueShift colourDrift|Motion=tunnelZoom wobble tiltX tiltY switches',
  texturecuts: 'Cuts=textureSet cuts',
  rings: 'Rings=ringsLow ringsHigh ringSpacing ringWeight ringWeightDrift ringEdge ringFacets ringTear|Centre=ringCentreX ringCentreY ringWander|Breath=ringBreath ringHold ringFlow ringPlayback|Wobble=ringWobble ringWobbleScale ringWobbleSpeed|Prism=prismAmount prismAngle prismSpin prismPatches prismSpread|Colour=ringColour ringContrast ringPaper ringSafety',
  fluted: 'Behind=glassScene marbleSwirl marbleDetail marbleSpread marbleShadow marbleDrift marbleFlow|Flutes=fluteWidth fluteLens fluteRib fluteTint fluteSoft fluteBend fluteStagger fluteSway|Glass=fluteGlass fluteHighlight fluteRainbow glassSafety|Window=paneOpen paneBreath paneSplit paneJag paneSeamA paneSeamB',
  soundtunnel: 'Tunnel=soundView soundTilt soundFolds soundHole soundSpacing soundLength|Flight=soundFly soundFlow soundSwing soundJourney soundSpin|Sound=soundReact soundRipple soundBeats soundStart soundDelay|Dots=soundDots soundDotSize soundLight soundGrain soundHaze soundFocus',
  louvre: 'Figure=totemFigure totemSize totemCopies totemFuse|Slats=slatCount slatLens slatBow slatSlip slatShift slatSeam|Colour=totemBands totemCycle totemRim|Motion=totemTurns totemSweep totemBob',
  strands: 'Strands=strandCount strandRows strandBend strandCurve strandRound strandCarry|Motion=strandSwing strandClimb|Light=strandTwinkle strandGlint strandWave strandWaveAngle strandEdge strandShade strandSpark strandMix',
  lantern: 'Lamp=lampShape lampSize lampCopies lampStagger lampBands lampStep|Glass=rodCount rodPower rodPrism rodBack rodUneven rodRoll|Motion=lampRise lampBreath|Light=lampHeat lampGlow lampSoft',
  agate: 'Rings=agateRings agateWidth agateWobble agateLobes agatePetals|Eyes=agateEyes agateSpread|Stone=agateStyle agateView agateMottle agateGrain agateChurn|Glow=agateRim agateGlow|Drift=agateFlow agateTravel',
  dotlattice: 'Dots=dotCount dotSize dotSoft dotBed|Shape=dotRelief dotFold dotTurn dotWander|Light=dotGlow dotBands dotPulse dotContrast|Colour=dotSplit dotLag',
  chromablocks: 'Rows=barShape barRows barWidth barUneven barOpen barFloor|Blocks=barMelt barSolid barFade barGlow barFringe|Lines=barStripe barLine barGap barDetail barFine barStand barLoose|Drift=barFlow barSlide barTravel barScroll barSwell barSteps|Pulse=barPulse barHits|Colour=barCycle',
  strata: 'Form=formKind formCount formBulk formSpread formFold formDetail|Turn=formTurn formNod|Light=formLight formRim',
  moire: 'Grating=moireForm moireLines moireWeight moireDetune moireAngle moireOffset moireCrisp|Motion=moireSwell moireSlide moireOrbit moireSweep|Colour=moireTint moireBands moireCycle moireEdge|Light=moireShine moireGhost moireSoft moireSafety',
  solidlight: 'Beam=rayForm rayPlace rayCount raySpread rayOpen raySlits rayThick rayReach|View=rayTurn rayTilt rayNear|Motion=raySwing raySpin rayChase rayChases|Smoke=raySmoke raySmokeSize rayDrift|Light=rayPower rayLamp rayFloor|Colour=rayHues rayCycle',
  cathedral: 'Arch=naveForm naveWide naveRib naveStep naveGap|View=naveZoom naveSide naveHigh naveBend naveTwist naveRise|Walk=naveTravel naveSway|Wave=navePulse naveWaves naveRuns|Light=naveLight naveWash naveUp naveNeon naveGlass naveMist|Floor=naveFloor naveRipple naveStone|Colour=naveHues naveCycle',
  fracture: 'Break=shardCut shardCount shardThick shardGap shardX shardY|Motion=shardMove shardAmount shardTumble shardStagger shardBeats|Light=shardLight shardRays shardFace shardShine shardRim shardSparks|Colour=shardHues shardCycle',
  iris: 'Eye=eyeSize eyePupil eyeSlit eyeLid eyeRows eyeWhite eyeVeins|Fibres=eyeFibres eyeRelief eyeCrown eyeCurl|Look=eyeLook eyeGlances eyeTogether eyeBlinks|Pulse=eyePulse eyePulses eyeStream eyeDive|Light=eyeGlow eyeShine eyeInside|Colour=eyeHues eyeCycle',
  eventhorizon: 'View=holeNear holeTilt holeRoll|Disc=holeInner holeOuter holeRings holeStorm holePower holeBeam holeHalo|Space=holeBend holeStars holeJets|Motion=holeSpin holeOrbit holeRock holePlunge holePulse holePulses|Colour=holeHues holeCycle',
  infinity: 'Solid=infForm infCut infTube infDash|View=infNear infTilt infTip|Mirrors=infDepth infHaze infFloor|Lamps=infLamps infLamp infOrbit|Motion=infTurn infDive infRun infPulse infPulses|Colour=infLight infHues infCycle',
  ferro: 'Magnets=ferroField ferroReach ferroMagnets ferroOrbit ferroPulse ferroPulses|Liquid=ferroForm ferroSpikes ferroSharp ferroHeat ferroOil|View=ferroNear ferroTilt ferroTurn ferroClimb|Light=ferroLight ferroLamps ferroWall|Colour=ferroHues ferroCycle',
  medusa: 'Swim=medusaPulse medusaPulses medusaSway medusaRise medusaTurn|Body=medusaCount medusaSize medusaBell medusaFrill medusaTilt|Threads=medusaTentacles medusaArms medusaLength|Light=medusaGlow medusaVeins medusaHeart medusaSpark medusaSparks medusaWater|Colour=medusaHues medusaCycle',
  lightning: 'Bolt=boltForm boltCount boltReach boltSpread boltWidth boltJag boltBranch|Motion=boltStrikes boltLinger boltCrawl boltTurn|Light=boltLight boltGlow boltCloud boltSea|Colour=boltHues boltCycle',
  swarm: 'Form=swarmFrom swarmTo swarmMorphs swarmStagger|Motion=swarmFlow swarmBurst swarmBursts swarmTurn|View=swarmNear swarmTilt swarmFocus|Sparks=swarmCount swarmSize swarmTrail swarmLight|Colour=swarmHues swarmCycle',
  corridor: 'Drawing=hallForm hallSize hallMove hallMoves|Hallway=hallRate hallCount hallSpeed hallAim hallLook hallBend hallTwist|Frame=hallWide hallFrame hallWave hallWaves|Line=hallWidth hallRough hallDust hallSolid|Light=hallLight hallPulse hallPulses|Colour=hallHues hallCycle',
  voxels: 'Shape=voxForm voxSize voxMove voxMoves voxTurn voxBurst voxBursts|Tiles=voxTile voxTiles voxCount voxGrid|View=voxNear voxTilt voxSway|Room=voxRoom voxWide voxFlow voxLoose voxWave|Colour=voxLight voxTint voxSpark voxHues voxCycle',
  afterimage: 'Dance=afterForm afterDance afterMoves afterSnap afterTurn afterCrew afterCanon|View=afterClose afterBody|Echoes=afterStamps afterCount afterWash afterLine afterBreak afterGrow afterGlow',
  creature: 'Creature=critBody critCross critWho critStrange critSwell|Beat=critNext critSwap critLife critBars critCast critPulse|Skin=critHoles critTear critMarks|Drawing=critInk critHold critPaper',
  masks: 'Faces=faceWho faceView faceCrown faceEyes faceStrange faceGround|Beat=faceNext faceSwap faceKick faceEnergy faceBars faceSing|Drawing=faceGrit faceHold',
  clay: 'Pile=clayWho clayPiles clayEyes clayStrange clayMarks clayThumbs|Beat=clayNext claySwap clayKick clayEnergy clayBars|View=claySide clayHigh clayDisc|Drawing=clayHold',
  paperstage: 'Paper=stageWho stageForm stageCut stageSize stageStrange|Beat=stageNext stageSwap stageKick stageEnergy stageBars|Light=stageSun stageShadow|Drawing=stageHold',
  brush: 'Strokes=strokeWho strokeFold strokeKind strokeWidth strokeStrange|Beat=strokeNext strokeSwap strokeKick strokeEnergy strokeBars strokeRate|Paint=strokeDry strokeSplash strokeHold',
  dancers: 'Dancers=danceWho danceCrew danceBuild danceDress danceCloth danceStrange|Beat=danceNext danceSwap danceKick danceEnergy danceBars danceEvery|Echoes=danceEchoes danceLag danceRings|Backdrop=danceFloor danceLeaves|Drawing=danceHold',
  arabesque: 'Growth=laceAmount laceGrows laceOverlap laceUneven laceSpread laceMorph laceZoom|Drawing=laceForm laceVary laceSize lacePetals laceDetail|Wall=laceGrid laceWall laceTiles laceTravel laceTurn|Line=laceMade laceLine laceFill laceVein laceHollow|Light=laceGlow laceLight|Colour=laceHues laceCycle',
  blacklight: 'Layout=doodleView doodleTravel|Drawing=doodlePattern doodleDeal doodleSize doodleDetail doodleMirror doodleVines doodleWobble doodleLine doodleFill doodleEcho|Motion=doodleRedraws doodleSpin doodleFlow|Light=doodleWave doodleWaves doodleZone doodleGlow doodleLight|Colour=doodleHues doodleCycle',
  rosettes: 'Flower=roseForm roseView roseCount roseRings rosePetals roseLace roseSizes|Difference=roseMix roseBuild roseDrift|Motion=roseTravel roseFlow roseTurn roseSwell roseSwells|Ink=roseRelief roseSplit roseWeight roseCrisp roseLight|Colour=roseHues roseCycle',
  opfold: 'Folds=creaseForm creaseDeal creaseFolds creaseSides creaseMirror creaseUneven creaseSkew creaseNest creaseBulge|Motion=creaseTravel creaseMoves creaseRun creaseFly|Print=creaseFill creaseStripes creaseSolid creaseLift creaseShade creaseLight|Colour=creaseTint creaseBack creaseHues creaseCycle',
};

/** An effect with a handful of settings, all of one sort, needs no groups. */
const EFFECT_GROUPS: Record<string, string> = {
  balance: 'All=gradeTemperature gradeTint|Shadows=gradeShadowTint gradeShadowColour|Highlights=gradeHighlightTint gradeHighlightColour',
  glow: 'Glow=glowSize glowThreshold glowTint glowSpread|Streak=glowStreak glowStreakAngle glowStreakShape',
  split: 'Split=splitShape splitAngle splitSamples splitThreshold|Wave=splitWaves splitTravel|Blocks=splitOrder splitBlocks splitChance',
  neon: 'Lines=neonLine neonWidth neonDetail neonColour|Hairs=neonTrail neonLength neonHair|Flow=neonFlow neonAngle neonCurl neonScale|Light=neonGlow neonPicture|Motion=neonCycles neonPulses',
  rays: 'Rays=rayLength rayFrom rayStreaks rayX rayY|Light=rayWhite rayDim|Motion=raySway rayTurns',
  arc: 'Bolts=arcCount arcSize arcJag arcWidth arcFollow|Light=arcGlow arcColour arcPicture|Motion=arcStrikes arcCrawl',
  bokeh: 'Lens=bokehShape bokehSize bokehRing bokehTurn|Light=bokehMany bokehFrom bokehLight bokehBlur|Motion=bokehDrift bokehTwinkle bokehTurns',
  pop: 'Depth=popFrom popSoft popBulge popSteps popShow|View=popTiltX popTiltY popSway popTurns|Light=popLight popLightAngle popShadow popFog',
  cloud: 'Dots=pointsDots pointsSize pointsColour pointsGlow|Form=pointsForm pointsHeight pointsSoft pointsScatter|View=pointsTilt pointsTurn pointsFocus pointsBlur pointsFog|Motion=pointsSway pointsTurns pointsSpins pointsTravel',
  raster: 'Lines=rasterLines rasterWidth rasterColour|Form=rasterHeight rasterSoft rasterSurface|View=rasterTilt rasterTurn|Motion=rasterScroll rasterSway rasterTurns',
  blocks: 'Blocks=blocksForm blocksCount blocksHeight blocksGap blocksVary|Look=blocksFace blocksBody blocksFog|View=blocksTilt blocksTurn|Motion=blocksSway blocksTurns blocksSpins blocksWave blocksWaves',
  sort: 'Sort=sortBy sortReverse sortLength sortUneven sortChance|Range=sortLow sortHigh sortInvert sortSwing sortSwingDepth|Shape=sortShape sortAngle sortCentreX sortCentreY sortSpin',
  strata: 'Lines=strataShape strataDensity strataWidth strataAngle strataCentreX strataCentreY strataPivot strataDots|Fill=strataFill strataShade strataGround strataBlack strataCarry|Colour=strataColours strataSpread strataColourFlow|Motion=strataFlow strataPush strataSafety',
  shatter: 'Break=shatterForm shatterCount shatterGap shatterX shatterY|Motion=shatterSpread shatterTumble shatterDrift shatterHits shatterReturn|Light=shatterEdge shatterGlint shatterSplit',
  dome: 'Dome=domeGlass domeSize domeWidth domeBend domeRipple domeScale domeX domeY|Light=domeSplit domeFilm domeShimmer domeRim|Motion=domeHits domeLife domeBurst domeWander|Hold=domeHold domeStop|Build up=domeBuild domeRush domeBuilds',
  print: 'Screen=printType printSize printAngle printWave printDot printMatrix printScroll printShimmer|Tone=printFloor printCeiling printMax printGain printSoft printInvert|Colour=printColour printInk printPaper printRetro|Edge=printArea printEdgeWidth printEdgeSense printEdgeFeather',
  led: 'Lamps=ledSize ledDot ledShape ledGaps|Light=ledBrightness ledGlow|Faults=ledDead ledScan ledFlicker',
  chars: 'Character=charSet charSize charWeight charContrast|Colour=charColour charInk charGaps charBrightness charFill charGlow|Motion=charSwaps charSwapChance',
  tiles: 'Tile=tileStyle tileSize tileJitter tileRelief|Grout=tileGrout tileGaps|Light=tileLight tileShine',
  flat: 'Bands=toonBands toonSoftness|Outline=toonOutline toonOutlineColor|Palette=toonOffset toonCycles',
  chrome: 'Surface=chromeFinish chromeRelief chromeSoft chromeTint chromeCover|Ripple=chromeMelt chromeScale|Motion=chromeTurns chromeCycles',
  cutup: 'Panels=cutupInside cutupLevels cutupBusy cutupFollow cutupZoom|Lines=cutupLine cutupLight|Motion=cutupInvert cutupCuts',
  track: 'Points=trackMark trackCount trackFrom trackSize trackInside|Lines=trackLinks trackWidth trackText|Colour=trackColour trackPicture',
  aura: 'Lines=auraForm auraSide auraGap auraWidth auraReach|Shape=auraFrom auraSmooth auraWave|Light=auraColour auraGlow auraPicture|Motion=auraRuns',
  laser: 'Beams=laserForm laserCount laserSpread laserWidth|Light=laserLight laserSmoke laserColour laserFollow laserPicture|Motion=laserSweep laserWave laserSweeps',
  spark: 'Sparks=sparkForm sparkMany sparkSize sparkTail|Light=sparkFrom sparkColour sparkGlow sparkPicture|Motion=sparkTravel sparkWind sparkLives sparkBlink',
  vapour: 'Smoke=vapourLength vapourCurl vapourScale vapourWisps vapourAngle|Light=vapourFrom vapourLight vapourTint vapourPicture|Motion=vapourRuns',
  scan: 'Sweep=scanForm scanCount scanAngle scanTrail scanKick|Light=scanLight scanWidth scanWires scanColour scanRest|Motion=scanRuns',
  blob: 'Glass=blobForm blobCount blobSize blobMerge blobBevel|Lens=blobBend blobZoom blobFrost blobSplit|Light=blobShine blobPicture|Motion=blobDrift blobTurns',
  grate: 'Glasses=grateForm grateSpokes grateReach grateLength grateOrders grateTurn|Light=grateFrom grateLight gratePure gratePicture|Motion=grateTurns grateBreath',
  sink: 'Hole=sinkCount sinkSize sinkPull sinkSwirl sinkX sinkY|Light=sinkRing sinkDisc sinkSplit|Motion=sinkOrbit sinkTurns sinkSpins',
  water: 'Water=waterScale waterFocus waterBend|Light=waterLight waterSplit waterDeep waterOver waterTint|Motion=waterRuns',
  defocus: 'Blur=defocusForm defocusAngle defocusKeep defocusLift|Centre=defocusX defocusY|Motion=defocusSway defocusTurns',
  refold: 'Folds=refoldForm refoldDepth refoldTurn refoldShift refoldGrow refoldZoom|Light=refoldLine refoldShade|Motion=refoldSway refoldSways refoldTurns',
  hyper: 'Tiles=hyperForm hyperSides hyperMeet hyperZoom hyperTurn|Light=hyperLine hyperFlip hyperFade|Motion=hyperDrift hyperDrifts hyperTurns',
  smear: 'Stretch=smearForm smearAt smearAngle smearTwist|Wave=smearWave smearScale|Light=smearSheen smearFade|Motion=smearSway smearSways smearRuns',
  vault: 'Rings=vaultForm vaultCount vaultTurn vaultZoom|Centre=vaultX vaultY|Light=vaultDepth vaultLine|Motion=vaultMove vaultSwing vaultLag vaultTurns',
  extrude: 'Blocks=extrudeForm extrudeDepth extrudeFrom extrudeSmooth extrudeAngle extrudeTwist extrudeX extrudeY|Light=extrudeSide extrudeFill extrudeBack extrudeFade|Bands=extrudeRib extrudeRibs extrudeRuns|Motion=extrudeSway extrudeTurns',
  wrap: 'Solid=wrapForm wrapSize wrapRepeat wrapRelief|Pose=wrapTilt wrapLean wrapTurn|Light=wrapShade wrapShine wrapRim wrapBehind|Motion=wrapSpins wrapSlides wrapSway',
  terrain: 'Land=terrainForm terrainHeight terrainScale terrainSmooth terrainLines|View=terrainTilt terrainNear|Light=terrainGlow terrainShade terrainFog terrainSky|Motion=terrainRuns terrainSway',
  chamber: 'Room=chamberForm chamberDepth chamberLens chamberStretch chamberTwist chamberX chamberY|Light=chamberEdge chamberFrame chamberShade chamberFog|Motion=chamberRuns chamberTurns chamberSway chamberSways',
  flight: 'Sheets=flightSheets flightDepth flightSize flightTwist flightScatter|Light=flightFrom flightEdge flightFog flightPicture|Motion=flightRuns flightSway',
  lake: 'Water=lakeForm lakeLine lakeRipple lakeScale lakeRings|Light=lakeLight lakeFade lakeBlur lakeTint lakeGlint|Motion=lakeRuns lakeDrops',
  silk: 'Cloth=silkForm silkFolds silkDepth silkSharp|Light=silkSheen silkShade|Motion=silkSway silkRuns',
  fur: 'Coat=furLength furFine furBright furClump furComb|Light=furShine furShade|Wind=furWind furGusts furAngle furRuns',
  brush: 'Brush=brushSize brushStretch brushLong brushCoarse|Paint=brushRelief brushShine brushRich|Motion=brushTurns',
  weave: 'Thread=weaveForm weaveCount weaveThick weaveFibre|Light=weaveShade weaveShine weaveCloth|Motion=weaveLoose weaveRuns weaveTurns',
  burn: 'Holes=burnFrom burnScale burnRough burnFollow burnLeft|Fire=burnForm burnRim burnHeat burnAsh burnChar|Motion=burnSwing burnTurns burnFlicker burnRuns',
  jolt: 'Breaks=joltSlices joltBlocks joltSize joltShift joltStretch|Look=joltSplit joltInvert joltLines|Timing=joltHits joltHold joltSteps joltChance',
  aerial: 'Echoes=aerialGhost aerialGhosts|Hold=aerialBend aerialSkew aerialRoll aerialRolls|Look=aerialSnow aerialRainbow aerialColour aerialHum aerialSoft',
  circuit: 'Console=circuitLines circuitColours circuitGrid|Faults=circuitSwap circuitWires circuitRepeat circuitCycle|Motion=circuitDeals circuitScroll',
  meter: 'Monitor=meterForm meterHeight meterFine meterFlip meterMirror meterInner|Light=meterLight meterColour meterGlow meterGrid meterPicture|Motion=meterTurns',
  wobb: 'Field=wobbForm wobbForce wobbWaves|Tube=wobbLines wobbWidth wobbColour wobbGlow|Light=wobbPile wobbSplit wobbPicture|Motion=wobbRuns',
  time: 'Time=slitSpan slitMode slitDirection slitDecay|Map=slitShape slitSlices slitSmooth slitBlocks slitScroll|Bend=slitTwist slitZoom|Colour=slitReach slitChroma',
  feedback: 'Echo=echoZoom echoRotate echoDriftX echoDriftY echoMelt echoKeep echoBlend|Centre=echoCentreX echoCentreY echoTiltX echoTiltY echoLens|Frame=echoFrame echoWindow echoRound echoSquare echoEdge|Colour=echoHue echoColourDrift echoPunch echoCrush|Glitch=echoEvents echoStreak echoStreakAxis echoBlock echoSlip echoPixel',
  mosh: 'Push=moshPush moshBlock moshSmooth moshHold|Damage=moshWrong moshDetail moshJump|Repair=moshHeal moshKeys',
  crt: 'Screen=crtMask crtMaskSize crtPhosphor crtCurve crtCorners crtBezel|Lines=crtLines crtLineDepth|Light=crtBrightness crtGlow',
  databend: 'Bend=databendMode databendAxis databendDistance databendRows databendRepeats|Damage=databendFeedback databendSplit|Motion=databendDepth databendCycles',
  warp: 'Warp=bendField bendScale bendAngle bendDetail bendPoints bendFalloff|Look=bendChroma bendCycles',
};
const SECTIONS: Record<string, string> = { Shape: 'Shape', Motion: 'Motion', Material: 'Look', Camera: 'View' };
export interface Group { title: string; keys: string[] }
/** A device's settings in their groups. One group with no title: nothing to tell apart. The layer's are its panels, which draw their own. */
export function groupsOf(layer: Layer, device: DeviceId, definitions: readonly ParameterDefinition[]): Group[] {
  const effect = effectOf(device), table = effect ? EFFECT_GROUPS[device] : INSTRUMENT_GROUPS[layer.kind], groups: Group[] = [], left = new Map(definitions.map(d => [d.key, d]));
  const add = (title: string, keys: string[]) => { if (!keys.length) return; const group = groups.find(g => g.title === title); if (group) group.keys.push(...keys); else groups.push({ title, keys }); };
  if (effect && !table) return [{ title: '', keys: [...left.keys()] }];
  for (const part of [table, isInstrument(layer.kind) && !effect ? SHARED : ''].filter(Boolean).join('|').split('|')) {
    const [title, keys = ''] = part.split('='); add(title, keys.split(' ').filter(key => left.delete(key)));
  }
  for (const d of left.values()) add(d.group ?? SECTIONS[d.section ?? ''] ?? 'More', [d.key]);
  return groups;
}
/** A setting's name inside its group, which has said the first word already: Path, then Length. */
export function nameIn(title: string, label: string, device: DeviceId): string {
  const name = shortName(label, device).replace(/(?<=.) per loop$/, '/loop').replace(/(?<=.) \((seconds|degrees|frames|s)\)$/, ''), [first, ...rest] = name.split(' '), same = (a: string, b: string) => a === b || a === 'palette' && b === 'colour' || `${a}s` === b || a === `${b}s`;
  if (!title || !rest.length || !/^(?!per\b)[a-z]/i.test(rest[0]) || !same(first.toLowerCase().replace('color', 'colour'), title.toLowerCase())) return name;
  return rest.join(' ').replace(/^./, c => c.toUpperCase());
}
/** Where a setting stands: its column and row, both from 0. */
export interface Spot { col: number; row: number }
export interface Flow { columns: number; heads: (Spot & { /** Columns the group runs across. */ span: number })[]; spots: Spot[][] }
/**
 * Groups run down the columns, `rows` high, each setting as many rows as `sizes` says. A group stays whole under its name;
 * one too long for a column runs on into the next. A short one further on fills the gap under one before it.
 */
export function flowGroups(sizes: readonly (readonly number[])[], rows: number, titled: boolean): Flow {
  const head = titled ? 1 : 0, left = sizes.map((_, i) => i), heads: Flow['heads'] = [], spots: Spot[][] = []; let col = -1, used = rows;
  while (left.length) {
    const fit = left.find(i => used + head + sizes[i].reduce((sum, n) => sum + n, 0) <= rows), i = fit ?? left[0];
    left.splice(left.indexOf(i), 1);
    if (fit === undefined) { col++; used = 0; }
    const from = col, top = used; let row = used + head;
    spots[i] = sizes[i].map(n => { if (row + n > rows && row > head) { col++; row = head; } const spot = { col, row }; row += n; return spot; });
    heads[i] = { col: from, row: top, span: col - from + 1 }; used = row;
  }
  return { columns: Math.max(1, col + 1), heads, spots };
}
/** Settings drawn under another name than their own, most of them choices: the one each is, and what its group calls it. */
const ALIASES: Record<string, [key: string, name?: string]> = {
  'Pattern family': ['style', 'Family'], 'Starting look': ['variant', 'Look'], Variant: ['variant'], 'Tile finish': ['fill', 'Finish'], 'Wave layout': ['sweep', 'Layout'], 'Shape profile': ['profile', 'Profile'], 'Path corners': ['corners', 'Corners'],
  'Pattern background': ['backgroundOpacity', 'Background'], 'Look sideways': ['popTiltX', 'Sideways'], 'Look up / down': ['popTiltY', 'Up / down'],
  'Oscilloscope mode': ['scopeMode', 'Mode'], 'Relief construction': ['reliefMode', 'Build'], 'Use sculpture colours in pattern': ['orbitPaletteLink', 'Use piece colours'], 'Follow sculpture rhythm': ['orbitPatternLink', 'Follow pieces'],
  'Reflection pattern': ['cellLightLayout', 'Pattern'], 'Light cycles per loop': ['cellLightCycles', 'Cycles'], 'Highlight input': ['cellAudioSource', 'Input'], 'Morph on next beat': ['foldMorphBeat', 'On next beat'],
};
/** The setting a label stands for. */
export const keyOf = (label: string, definitions: readonly ParameterDefinition[]): string | undefined => definitions.find(d => d.label === label)?.key ?? ALIASES[label]?.[0];
export const aliasName = (label: string): string | undefined => ALIASES[label]?.[1];
