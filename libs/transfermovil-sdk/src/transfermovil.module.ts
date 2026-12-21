import { Module, Logger } from '@nestjs/common';
import { TransfermovilService } from './transfermovil.service';
import { TransfermovilMockService } from './transfermovil-mock.service';

const TRANSFERMOVIL_MOCK = process.env.TRANSFERMOVIL_MOCK === 'true';

const TRANSFERMOVIL_PROVIDER = {
  provide: 'TRANSFERMOVIL_SERVICE',
  useFactory: () => {
    const logger = new Logger('TransfermovilModule');
    if (TRANSFERMOVIL_MOCK) {
      logger.log('🔧 TRANSFERMOVIL_MOCK=true — usando TransfermovilMockService');
      return new TransfermovilMockService();
    }
    logger.log('✅ TRANSFERMOVIL_MOCK=false — usando TransfermovilService real');
    return new TransfermovilService();
  },
};

@Module({
  providers: [TRANSFERMOVIL_PROVIDER, TransfermovilService, TransfermovilMockService],
  exports: [TRANSFERMOVIL_PROVIDER, TransfermovilService, TransfermovilMockService],
})
export class TransfermovilModule {}
