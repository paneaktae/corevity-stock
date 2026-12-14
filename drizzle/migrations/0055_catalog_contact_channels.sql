-- WhatsApp and Instagram contact buttons on catalog pages, editable in Settings.
ALTER TABLE quotation_settings ADD COLUMN whatsapp_number TEXT NOT NULL DEFAULT '';
ALTER TABLE quotation_settings ADD COLUMN instagram_url TEXT NOT NULL DEFAULT '';
-- The same verified accounts the corporate website publishes.
UPDATE quotation_settings SET whatsapp_number='66656738782', instagram_url='https://www.instagram.com/corevityusedgym/' WHERE id='default';
