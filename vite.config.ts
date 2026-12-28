import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [react(), tailwindcss()],
    worker: {
      format: 'es',
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
      dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei'],
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'three',
        'three/examples/jsm/environments/RoomEnvironment.js',
        'three/examples/jsm/loaders/GLTFLoader.js',
        'three/examples/jsm/utils/BufferGeometryUtils.js',
        '@react-three/fiber',
        '@react-three/drei',
        'lucide-react',
        'motion/react',
        'recharts',
        'd3',
      ],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            const normalizedId = id.replace(/\\/g, '/');
            if (!normalizedId.includes('/node_modules/')) {
              if (/\/src\/utils\/(iranShahr|iranplanet)/.test(normalizedId)) {
                return 'feature-iran-shahr';
              }
              if (/\/src\/utils\/takvinAi\//.test(normalizedId)) {
                return 'feature-takvin-ai';
              }
              if (/\/src\/utils\/skyIsland\//.test(normalizedId)) {
                return 'feature-sky-island';
              }
              if (/\/src\/utils\/unifiedSubsystemBackupEngine\.ts$/.test(normalizedId)) {
                return 'feature-save-subsystems';
              }
              if (
                /\/src\/utils\/(threeThousandDaosEngine|worldBossEventEngine|asyncPvpTournamentEngine|blackMarketAuctionEngine|studioMonetizationEngine|clanFederationEngine|cosmeticBattlePassEngine|scenarioEditorEngine|archaeologyRelicsEngine|beastTamingEngine|orbitalTeleportEngine|goldMasterEngine|trialTowerEngine|alchemyRunesEngine|geneticEngineeringEngine|terraformingClimateEngine|cultureTourismEngine|macroEconomyEngine|justiceSecurityEngine|cloudSyncAccountEngine|photoTimelapseEngine|globalLocalizationEngine|diplomacyEngine|galacticTradeEngine|spaceCombatEngine|megastructureEngine|techEvolutionEngine|ascensionEngine|cultivationSectsEngine|chronicleLineageEngine|apocalypseCrisisEngine|multiverseEngine|dynamicWorldEngine|audioVfxEngine|mobileOptimizationEngine|androidReleaseEngine|colonyEngine|fleetEngine|spaceshipEngine)\.ts$/.test(
                  normalizedId,
                )
              ) {
                return 'feature-empire-engines';
              }
              return undefined;
            }
            if (
              /\/node_modules\/(three|@react-three\/[^/]+|three-stdlib|three-mesh-bvh|troika-three-[^/]+|@monogrid\/gainmap-js)\//.test(
                normalizedId,
              )
            ) {
              return 'vendor-three';
            }
            if (/\/node_modules\/(firebase|@firebase)\//.test(normalizedId)) {
              return 'vendor-firebase';
            }
            if (/\/node_modules\/(motion|framer-motion)\//.test(normalizedId)) {
              return 'vendor-motion';
            }
            if (/\/node_modules\/(react|react-dom|react-is|scheduler)\//.test(normalizedId)) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
