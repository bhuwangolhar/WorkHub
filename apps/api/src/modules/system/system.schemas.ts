import { metadataParamsSchema, metadataQuerySchema } from '@workhub/shared';
import { validate } from '../../common/middleware/validate';

export const getMetadataRequest = validate({
  params: metadataParamsSchema,
  query: metadataQuerySchema,
});
