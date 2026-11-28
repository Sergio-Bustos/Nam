-- Datos de ejemplo (Cali, Colombia). Ejecuta DESPUÉS de schema.sql. Cambia lat/lng por tu ciudad.
delete from public.products; delete from public.restaurants;
with r as (insert into public.restaurants (name,description,cuisine,emoji,rating,eta_min,eta_max,min_order,address,lat,lng) values ('Parrilla La 5ta','Carnes a la brasa, chorizo y arepas con queso. Sabor de domingo todos los días.','parrilla','🥩',4.8,25,40,15000,'Av. 5N #23-40, Cali',3.4655,-76.53) returning id)
insert into public.products (restaurant_id,name,description,price,category,emoji,popular) select r.id,v.name,v.description,v.price,v.category,v.emoji,v.popular from r, (values
('Churrasco con papas','300 g de lomo fino, papas criollas y chimichurri',38900,'Parrilla','🥩',true),
('Picada para dos','Chicharrón, chorizo, morcilla, arepa y yuca',54900,'Parrilla','🍖',true),
('Arepa con queso','Arepa de maíz pelao rellena de queso costeño',9500,'Entradas','🫓',false),
('Chorizo santarrosano','Dos chorizos a la brasa con limón',14900,'Entradas','🌭',false),
('Limonada de coco','Cremosa y bien fría',8900,'Bebidas','🥥',false),
('Gaseosa 400 ml','Elige tu sabor',4500,'Bebidas','🥤',false)
) as v(name,description,price,category,emoji,popular);
with r as (insert into public.restaurants (name,description,cuisine,emoji,rating,eta_min,eta_max,min_order,address,lat,lng) values ('Pizza Nonna','Masa madre de 48 horas, horno de leña y salsa de tomate de la casa.','pizza','🍕',4.7,20,35,18000,'Cra. 24 #5-80, Cali',3.44,-76.539) returning id)
insert into public.products (restaurant_id,name,description,price,category,emoji,popular) select r.id,v.name,v.description,v.price,v.category,v.emoji,v.popular from r, (values
('Margherita','Tomate, mozzarella fior di latte y albahaca',32900,'Pizzas','🍕',true),
('Pepperoni','Doble pepperoni y orégano',36900,'Pizzas','🍕',true),
('Cuatro quesos','Mozzarella, gorgonzola, parmesano y provolone',39900,'Pizzas','🧀',false),
('Calzone','Relleno de jamón, ricota y champiñones',29900,'Pizzas','🥟',false),
('Tiramisú','Receta de la nonna',14900,'Postres','🍮',false),
('Limonada cerezada','Con cereza y hierbabuena',8500,'Bebidas','🍒',false)
) as v(name,description,price,category,emoji,popular);
with r as (insert into public.restaurants (name,description,cuisine,emoji,rating,eta_min,eta_max,min_order,address,lat,lng) values ('Burger Lab','Hamburguesas smash con ingredientes locales y papas criollas.','hamburguesas','🍔',4.6,15,30,12000,'Calle 9 #34-10, Cali',3.43,-76.545) returning id)
insert into public.products (restaurant_id,name,description,price,category,emoji,popular) select r.id,v.name,v.description,v.price,v.category,v.emoji,v.popular from r, (values
('Smash Clásica','Doble carne smash, queso cheddar, pickles y salsa lab',24900,'Hamburguesas','🍔',true),
('Bacon BBQ','Tocineta crocante, cebolla caramelizada y BBQ ahumada',28900,'Hamburguesas','🥓',true),
('Pollo crispy','Pechuga apanada, coleslaw y mayo picante',25900,'Hamburguesas','🍗',false),
('Papas criollas','Con salsa de ají de la casa',11900,'Acompañantes','🥔',false),
('Aros de cebolla','Crocantes, ración para compartir',10900,'Acompañantes','🧅',false),
('Malteada de vainilla','Espesa y cremosa',13900,'Bebidas','🥤',false)
) as v(name,description,price,category,emoji,popular);
with r as (insert into public.restaurants (name,description,cuisine,emoji,rating,eta_min,eta_max,min_order,address,lat,lng) values ('Sushi Kanpai','Rolls, nigiri y ramen. Pescado fresco, entrega cuidada.','sushi','🍣',4.9,30,45,25000,'Av. 6N #28-35, Cali',3.462,-76.527) returning id)
insert into public.products (restaurant_id,name,description,price,category,emoji,popular) select r.id,v.name,v.description,v.price,v.category,v.emoji,v.popular from r, (values
('Roll California x8','Cangrejo, aguacate y pepino',27900,'Rolls','🍣',true),
('Roll Salmón Tempura x8','Salmón, queso crema, tempura y anguila',34900,'Rolls','🍤',true),
('Nigiri mixto x6','Salmón, atún y camarón',32900,'Nigiri','🍙',false),
('Ramen de cerdo','Caldo tonkotsu, huevo marinado y cebollín',29900,'Calientes','🍜',false),
('Gyozas x6','De cerdo, a la plancha',16900,'Entradas','🥟',false),
('Té verde frío','Sin azúcar',6900,'Bebidas','🍵',false)
) as v(name,description,price,category,emoji,popular);
with r as (insert into public.restaurants (name,description,cuisine,emoji,rating,eta_min,eta_max,min_order,address,lat,lng) values ('Sabor del Pacífico','Encocado, tostones, sancocho de pescado y jugos de borojó.','colombiana','🥥',4.8,25,40,16000,'Cra. 8 #12-20, Cali',3.451,-76.533) returning id)
insert into public.products (restaurant_id,name,description,price,category,emoji,popular) select r.id,v.name,v.description,v.price,v.category,v.emoji,v.popular from r, (values
('Encocado de camarón','Con arroz de coco y tostones',42900,'Platos','🍤',true),
('Sancocho de pescado','Con plátano, yuca y arroz blanco',36900,'Platos','🍲',true),
('Arroz con pollo','Receta casera con verduras',24900,'Platos','🍛',false),
('Tostones con hogao','Plátano verde crocante',12900,'Entradas','🍌',false),
('Jugo de borojó','El clásico energizante del Pacífico',9900,'Bebidas','🥤',false),
('Cocadas','Tres cocadas de la casa',7900,'Postres','🥥',false)
) as v(name,description,price,category,emoji,popular);
with r as (insert into public.restaurants (name,description,cuisine,emoji,rating,eta_min,eta_max,min_order,address,lat,lng) values ('Dulce Tentación','Postres, helados artesanales, brownies y café de origen.','postres','🍰',4.7,15,25,8000,'Calle 5 #38-60, Cali',3.425,-76.54) returning id)
insert into public.products (restaurant_id,name,description,price,category,emoji,popular) select r.id,v.name,v.description,v.price,v.category,v.emoji,v.popular from r, (values
('Brownie con helado','Chocolate 70 % y helado de vainilla',15900,'Postres','🍫',true),
('Cheesecake de maracuyá','Base de galleta y salsa natural',14900,'Postres','🍰',true),
('Helado artesanal 3 bolas','Elige entre 8 sabores',13900,'Helados','🍨',false),
('Waffle con frutas','Fresa, banano y arequipe',18900,'Postres','🧇',false),
('Capuchino','Café de origen del Cauca',7500,'Bebidas','☕',false),
('Chocolate caliente','Con malvaviscos',8900,'Bebidas','🍫',false)
) as v(name,description,price,category,emoji,popular);
