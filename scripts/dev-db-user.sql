-- IBA PRE LOKÁLNY VÝVOJ: používateľ webu so slabým heslom. V produkcii vytvor vlastný.
create user adresar_web_app password 'dev' in role adresar_web;
alter role adresar_web_app set statement_timeout = '5s';
