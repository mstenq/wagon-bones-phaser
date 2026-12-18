import { Renderer, Scene } from 'phaser';
import { FONTS } from '../../game/Constants';

// Phaser 4.0 compares interpolated texture slots by exact equality. SwiftShader
// can lose parts of rotated cards and labels in a multi-texture batch.
function configureCardRendering(renderer: Scene['renderer']): void {
  if (!(renderer instanceof Renderer.WebGL.WebGLRenderer) || renderer.renderNodes.maxParallelTextureUnits === 1) return;
  const gl = renderer.gl;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  if (info && /SwiftShader/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) {
    renderer.renderNodes.setMaxParallelTextureUnits(1);
  }
}

export class Boot extends Scene {
  constructor() {
    super('Boot');
  }

  create() {
    configureCardRendering(this.renderer);
    // Phaser bakes text into textures. Request the actual faces before creating any labels.
    const fonts = [FONTS.TITLE, FONTS.NUMBER, FONTS.WESTERN];
    Promise.allSettled(fonts.map((font) => document.fonts.load(`16px "${font}"`))).then(() => {
      this.scene.start('Preloader', {});
    });
  }
}
