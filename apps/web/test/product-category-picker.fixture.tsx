import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ProductCategoryPicker } from '../src/components/product-category-picker';
import DateRangePicker from '../src/components/range-picker';
import { Combobox, ComboboxAnchor, ComboboxInput } from '../src/components/ui/combobox';
import { Input } from '../src/components/ui/input';
import { Select, SelectTrigger, SelectValue } from '../src/components/ui/select';
import '../src/styles.css';

function Fixture() {
  const [value, setValue] = useState('');
  return (
    <div data-admin-ui='true' data-density='compact' className='admin-form'>
      <Input id='height-input' />
      <Select><SelectTrigger id='height-select'><SelectValue placeholder='Chọn' /></SelectTrigger></Select>
      <Combobox><ComboboxAnchor><ComboboxInput id='height-combobox' /></ComboboxAnchor></Combobox>
      <DateRangePicker triggerProps={{ id: 'height-date' }} />
      <ProductCategoryPicker
      id='product-draft-5'
      value={value}
      onValueChange={setValue}
      categories={[
        { id: 'food', name: 'Cà phê', groupName: 'Thực phẩm', subGroupName: 'Đồ uống' },
        ...Array.from({ length: 15 }, (_, index) => ({
          id: `food-${index}`,
          name: `Thực phẩm ${index + 1}`,
          groupName: 'Thực phẩm',
        })),
        { id: 'old', name: 'Đã ngừng', groupName: 'Thủ công', unavailable: true },
        { id: 'art', name: 'Đồ gỗ', groupName: 'Thủ công' },
        { id: 'art-2', name: 'Đồ gốm', groupName: 'Thủ công' },
      ]}
      />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Fixture />);
