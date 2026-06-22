from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0007_restaurant_owner_registration'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='account_type',
            field=models.CharField(blank=True, default='', max_length=20),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='address_line1',
            field=models.CharField(blank=True, default='', max_length=255),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='address_line2',
            field=models.CharField(blank=True, default='', max_length=255),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='bank_name',
            field=models.CharField(blank=True, default='', max_length=150),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='business_type',
            field=models.CharField(blank=True, default='', max_length=30),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='cancelled_cheque_document',
            field=models.FileField(blank=True, null=True, upload_to='restaurant_docs/cheque/'),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='city',
            field=models.CharField(blank=True, default='', max_length=100),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='fssai_expiry',
            field=models.DateField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='google_maps_link',
            field=models.URLField(blank=True, default=''),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='gst_document',
            field=models.FileField(blank=True, null=True, upload_to='restaurant_docs/gst/'),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='locality',
            field=models.CharField(blank=True, default='', max_length=120),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='outlet_type',
            field=models.CharField(blank=True, default='', max_length=20),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='owner_name_on_pan',
            field=models.CharField(blank=True, default='', max_length=150),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='pincode',
            field=models.CharField(blank=True, default='', max_length=10),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='state',
            field=models.CharField(blank=True, default='', max_length=100),
        ),
    ]
