import { Service } from '@angular/core';

@Service()
export class VersionService {
    version: string = '0.1.0-alpha';

    getVersion(): string {
        return this.version;
    }
}
