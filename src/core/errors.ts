export class EngineError extends Error {
  constructor(
    message: string,
    public readonly engineName: string,
  ) {
    super(message);
    this.name = "EngineError";
  }
}

export class NoEngineAvailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NoEngineAvailableError";
  }
}
