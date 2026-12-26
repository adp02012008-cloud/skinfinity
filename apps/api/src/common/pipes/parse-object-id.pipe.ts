import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';
import { ERROR_CODES } from '../constants/error-codes';
import { isValidObjectId } from '../../database/utils/query-safety.util';

@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, Types.ObjectId> {
  transform(value: string): Types.ObjectId {
    if (typeof value !== 'string' || !isValidObjectId(value)) {
      throw new BadRequestException({
        code: ERROR_CODES.INVALID_IDENTIFIER,
        message: 'Invalid identifier format.',
      });
    }
    return new Types.ObjectId(value);
  }
}
