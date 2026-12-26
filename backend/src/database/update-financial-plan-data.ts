import logger from '../logger';

logger.error('The global financial-plan updater is disabled until the legacy plan owner and migration are approved.');
process.exitCode = 1;
