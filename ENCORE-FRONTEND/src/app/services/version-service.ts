import { Service } from '@angular/core';

@Service()
export class VersionService {
    version: string = '0.1.1';

    getVersion(): string {
        return this.version;
    }
}
