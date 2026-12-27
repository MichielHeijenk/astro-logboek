// Slepen, knijpen en scrollen om een vlak te verschuiven en te vergroten. Voor de hemelkaart en de fotoviewer.

const begrens = (x, grens) => Math.max(-grens, Math.min(grens, x));

export class Zoomvlak {
  zoom = 1;
  /** Verschuiving van het midden, in pixels. */
  x = 0;
  y = 0;
  #vingers = new Map();
  #afgelegd = 0;

  /**
   * @param {HTMLElement} element
   * @param {{grootste: number, grens: () => [number, number], teken: Function,
   *   opTik?: Function, opSlepen?: Function, opWijzen?: Function, opBegin?: Function}} opties
   *   grens: hoe ver het midden mag verschuiven; opSlepen: slepen terwijl er niet is ingezoomd;
   *   opWijzen: bewegen met de muis zonder knop
   */
  constructor(element, opties) {
    this.element = element;
    this.opties = opties;
    element.addEventListener('pointerdown', e => {
      element.setPointerCapture(e.pointerId);
      if (!this.#vingers.size) this.#afgelegd = 0;
      this.#vingers.set(e.pointerId, [e.clientX, e.clientY]);
      opties.opBegin?.(e);
    });
    element.addEventListener('pointermove', e => this.#beweeg(e));
    for (const soort of ['pointerup', 'pointercancel']) {
      element.addEventListener(soort, e => {
        const was = this.#vingers.delete(e.pointerId);
        if (was && soort === 'pointerup' && !this.#vingers.size && this.#afgelegd < 8) opties.opTik?.(e);
      });
    }
    element.addEventListener(
      'wheel',
      e => {
        if (this.zoom === 1 && e.deltaY > 0) return; // dan gewoon de pagina laten scrollen
        e.preventDefault();
        this.vergroot(Math.exp(-e.deltaY * 0.0015), ...this.vanMidden(e.clientX, e.clientY));
      },
      { passive: false },
    );
  }

  /** Schermpunt ten opzichte van het midden van het element. */
  vanMidden(clientX, clientY) {
    const b = this.element.getBoundingClientRect();
    return [clientX - b.left - b.width / 2, clientY - b.top - b.height / 2];
  }

  /** Vergroot rond een punt, zodat dat punt op zijn plek blijft. */
  vergroot(factor, x = 0, y = 0) {
    const nieuw = Math.max(1, Math.min(this.opties.grootste, this.zoom * factor));
    const echt = nieuw / this.zoom;
    this.zoom = nieuw;
    this.x = nieuw === 1 ? 0 : x - (x - this.x) * echt;
    this.y = nieuw === 1 ? 0 : y - (y - this.y) * echt;
    this.bijwerken();
  }

  zetOp(zoom, x, y) {
    Object.assign(this, { zoom, x, y });
    this.bijwerken();
  }
  herstel() {
    this.zetOp(1, 0, 0);
  }

  bijwerken() {
    const [gx, gy] = this.opties.grens();
    this.x = begrens(this.x, gx);
    this.y = begrens(this.y, gy);
    this.opties.teken();
  }

  #beweeg(e) {
    const oud = this.#vingers.get(e.pointerId);
    if (!oud) {
      if (e.pointerType === 'mouse') this.opties.opWijzen?.(e);
      return;
    }
    const nieuw = [e.clientX, e.clientY];
    const dx = nieuw[0] - oud[0];
    const dy = nieuw[1] - oud[1];
    this.#afgelegd += Math.hypot(dx, dy);
    this.#vingers.set(e.pointerId, nieuw);
    if (this.#vingers.size === 2) {
      const ander = [...this.#vingers].find(([id]) => id !== e.pointerId)[1];
      const afstandTot = p => Math.hypot(p[0] - ander[0], p[1] - ander[1]);
      this.#afgelegd = Infinity;
      this.vergroot(
        afstandTot(nieuw) / Math.max(1, afstandTot(oud)),
        ...this.vanMidden((nieuw[0] + ander[0]) / 2, (nieuw[1] + ander[1]) / 2),
      );
    } else if (this.zoom > 1) {
      this.x += dx;
      this.y += dy;
      this.bijwerken();
    } else this.opties.opSlepen?.(e);
  }
}
