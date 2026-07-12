export class ProjectOSError extends Error {
  readonly exitCode: number;
  readonly hint?: string;

  constructor(message: string, options: { exitCode?: number; hint?: string } = {}) {
    super(message);
    this.name = new.target.name;
    this.exitCode = options.exitCode ?? 1;
    this.hint = options.hint;
  }
}

export class NotAWorkspaceError extends ProjectOSError {
  constructor(startDir: string) {
    super(`No ProjectOS workspace found from ${startDir} upwards.`, {
      hint: 'Run `projectos init` in your project directory first.',
    });
  }
}

export class ConfigError extends ProjectOSError {}

export class ProviderError extends ProjectOSError {
  readonly provider: string;

  constructor(provider: string, message: string, options: { hint?: string } = {}) {
    super(`[${provider}] ${message}`, options);
    this.provider = provider;
  }
}
