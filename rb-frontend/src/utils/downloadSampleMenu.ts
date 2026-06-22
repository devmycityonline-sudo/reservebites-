const SAMPLE_MENU_CSV = `Category,Item Name,Description,Veg/Non-Veg,Price (INR)
Starters,Paneer Tikka,Grilled cottage cheese cubes,Veg,249
Starters,Chicken 65,Spicy fried chicken bites,Non-Veg,299
Main Course,Dal Makhani,Creamy black lentils,Veg,199
Main Course,Butter Chicken,Classic tomato gravy chicken,Non-Veg,349
Breads,Butter Naan,Soft leavened bread,Veg,59
Beverages,Mango Lassi,Sweet yogurt drink,Veg,99
`;

export const downloadSampleMenuTemplate = () => {
  const blob = new Blob([SAMPLE_MENU_CSV], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'reservebites-menu-template.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
