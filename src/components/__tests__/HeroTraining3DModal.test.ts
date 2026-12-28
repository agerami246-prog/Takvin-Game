import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { Hero } from '../../types/game';
import {
  handleHeroTrainingModalMouseDown,
  HeroTraining3DModal,
  stopHeroTrainingModalPropagation,
} from '../HeroTraining3DModal';
import { disposeHeroTraining3DResources } from '../HeroTraining3DViewport';

const testHero: Hero = {
  id: 'hero-training-test',
  name: 'آذر',
  title: 'نگهبان سپیده',
  race: 'انسان',
  heroClass: 'warrior',
  power: 120,
  age: 24,
  ability: 'آذرخش',
  rarity: 'rare',
  seedId: 'eden' as Hero['seedId'],
  knowledgeLevelAtCreation: 1,
  xp: 240,
  unlockedSkills: [],
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('HeroTraining3DModal', () => {
  it('keeps clicks inside the modal from closing it while preserving backdrop dismissal', () => {
    const onClose = vi.fn();
    const stopPropagation = vi.fn();
    const backdrop = {} as HTMLDivElement;
    const nestedMenuButton = {} as EventTarget;

    handleHeroTrainingModalMouseDown(
      { target: nestedMenuButton, currentTarget: backdrop, stopPropagation },
      onClose,
    );

    expect(onClose).not.toHaveBeenCalled();
    expect(stopPropagation).toHaveBeenCalledTimes(1);

    handleHeroTrainingModalMouseDown(
      { target: backdrop, currentTarget: backdrop, stopPropagation },
      onClose,
    );

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(stopPropagation).toHaveBeenCalledTimes(2);

    stopHeroTrainingModalPropagation({ stopPropagation });
    expect(stopPropagation).toHaveBeenCalledTimes(3);
  });

  it('renders the selected hero, accessible dialog, and 3D viewport', () => {
    const markup = renderToStaticMarkup(
      React.createElement(HeroTraining3DModal, {
        hero: testHero,
        availableWisdom: 300,
        isSaving: false,
        feedback: null,
        onClose: vi.fn(),
        onUnlockSkill: vi.fn(),
      }),
    );

    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('aria-modal="true"');
    expect(markup).toContain('آذر');
    expect(markup).toContain('<canvas');
    expect(markup).toContain('درخت مهارت');
    expect(markup).toContain('aria-label="تمرین ورزش"');
    expect(markup).toContain('aria-label="تمرین مبارزه"');
    expect(markup).toContain('aria-label="تمرین مطالعه"');
    expect(markup).toContain('aria-label="تمرین درک قانون"');
    expect(markup).toContain('data-training-mode="workout"');
    expect(markup).toContain('data-training-mode="combat"');
    expect(markup).toContain('data-training-mode="study"');
    expect(markup).toContain('data-training-mode="dao"');
  });

  it('disposes shared geometries, materials, textures, and renderer once', () => {
    const scene = new THREE.Scene();
    const geometry = new THREE.BoxGeometry();
    const texture = new THREE.Texture();
    const material = new THREE.MeshBasicMaterial({ map: texture });
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3));
    const particleMaterial = new THREE.PointsMaterial({ color: 0xffffff });
    const firstMesh = new THREE.Mesh(geometry, material);
    const sharedResourceMesh = new THREE.Mesh(geometry, material);
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    scene.add(firstMesh, sharedResourceMesh, particles);

    const geometryDispose = vi.spyOn(geometry, 'dispose');
    const materialDispose = vi.spyOn(material, 'dispose');
    const textureDispose = vi.spyOn(texture, 'dispose');
    const particleGeometryDispose = vi.spyOn(particleGeometry, 'dispose');
    const particleMaterialDispose = vi.spyOn(particleMaterial, 'dispose');
    const rendererDispose = vi.fn();

    disposeHeroTraining3DResources(scene, { dispose: rendererDispose });

    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(materialDispose).toHaveBeenCalledTimes(1);
    expect(textureDispose).toHaveBeenCalledTimes(1);
    expect(particleGeometryDispose).toHaveBeenCalledTimes(1);
    expect(particleMaterialDispose).toHaveBeenCalledTimes(1);
    expect(rendererDispose).toHaveBeenCalledTimes(1);
  });
});