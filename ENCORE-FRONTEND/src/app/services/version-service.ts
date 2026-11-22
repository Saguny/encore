import { Service } from '@angular/core';

@Service()
export class VersionService {
    version: string = '0.0.1';

    getVersion(): string {
        return this.version;
    }
}
