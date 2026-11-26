const mongoose = require('mongoose');

const wholeNonNegative = {
  validator: (value) => Number.isInteger(value) && value >= 0,
  message: '{PATH} must be a whole number of 0 or more',
};

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    price: {
      type: Number,
      required: true,
      validate: wholeNonNegative,
    },
    stock: {
      type: Number,
      required: true,
      validate: wholeNonNegative,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);
