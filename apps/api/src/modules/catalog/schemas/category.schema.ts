import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type CategoryDocument = HydratedDocument<Category>;

@Schema({ collection: COLLECTIONS.CATEGORIES, timestamps: true, strict: true })
export class Category {
  @Prop({ required: true, trim: true, maxlength: 100 })
  name: string;

  @Prop({ required: true, lowercase: true, trim: true, maxlength: 120 })
  slug: string;

  @Prop({ trim: true, maxlength: 500 })
  description?: string;

  @Prop({ type: Types.ObjectId, ref: 'Category', default: null })
  parentCategoryId: Types.ObjectId | null;

  @Prop({ type: [String], default: [] })
  pathSlugs: string[];

  @Prop({ type: Types.ObjectId, ref: 'FileAsset' })
  imageAssetId?: Types.ObjectId;

  @Prop({ type: [String], default: [] })
  attributeKeys: string[];

  @Prop({ default: 0, min: 0 })
  displayOrder: number;

  @Prop({ default: true })
  isActive: boolean;
}

export const CategorySchema = SchemaFactory.createForClass(Category);
CategorySchema.index({ slug: 1 }, { unique: true, name: 'uq_categories_slug' });
CategorySchema.index({ parentCategoryId: 1, displayOrder: 1 }, { name: 'idx_categories_parent_order' });
CategorySchema.index({ pathSlugs: 1 }, { name: 'idx_categories_path' });
