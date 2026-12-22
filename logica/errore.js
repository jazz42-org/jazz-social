// Un errore da mostrare a chi usa l'app: messaggio in italiano e stato HTTP.
export class Errore extends Error { constructor(m, stato = 400) { super(m); this.stato = stato; } }
